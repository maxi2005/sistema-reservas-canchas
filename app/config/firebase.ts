import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  deleteUser,
  type User,
} from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, getDoc, updateDoc, deleteDoc, query, where, getDocs, addDoc, Timestamp, writeBatch } from 'firebase/firestore';
import { getFirebaseConfig } from './firebaseConfig';
import { sendBookingApprovedEmail, sendBookingRejectedEmail } from '../lib/bookingEmail';
import { getEmailError, sanitizeEmail } from '../lib/formValidation';
import { extractTimeSlotsFromDateField } from '../lib/courtTimeSlots';
import { bookingBlocksSport, isMultiSportVenue } from '../lib/bookingVenue';

const app = initializeApp(getFirebaseConfig());

// Inicializar servicios
export const auth = getAuth(app);
export const db = getFirestore(app);

// Forzar el envío de correos (como olvidé mi contraseña) en Español
auth.languageCode = 'es';

// Funciones de Autenticación
export const signUp = async (email: string, password: string) => {
  try {
    const normalized = sanitizeEmail(email);
    const emailErr = getEmailError(normalized);
    if (emailErr) {
      return { success: false, error: emailErr, code: 'app/invalid-email' };
    }

    const userCredential = await createUserWithEmailAndPassword(auth, normalized, password);
    try {
      await sendEmailVerification(userCredential.user);
      return { success: true, user: userCredential.user, verificationEmailSent: true };
    } catch (error: any) {
      const code = error?.code ?? '';
      try {
        await deleteUser(userCredential.user);
      } catch {
        /* cuenta huérfana: el usuario puede borrarla desde Firebase Console */
      }
      if (code === 'auth/invalid-email' || code === 'auth/invalid-recipient') {
        return {
          success: false,
          error: 'No pudimos enviar el correo a esa dirección. Revisa que sea correcta.',
          code,
        };
      }
      return {
        success: false,
        error: 'No pudimos enviar el correo de verificación. Revisa la dirección o intenta más tarde.',
        code: code || 'auth/verification-email-failed',
      };
    }
  } catch (error: any) {
    return { success: false, error: error.message, code: error.code };
  }
};

/** Reenvía el correo con el enlace de verificación (usuario debe estar en sesión). */
export const sendVerificationEmail = async (user: User) => {
  try {
    await sendEmailVerification(user);
    return { success: true as const };
  } catch (error: any) {
    return { success: false as const, error: error.message, code: error.code };
  }
};

export const signIn = async (email: string, password: string) => {
  try {
    const normalized = sanitizeEmail(email);
    const emailErr = getEmailError(normalized);
    if (emailErr) {
      return { success: false, error: emailErr, code: 'app/invalid-email' };
    }

    const userCredential = await signInWithEmailAndPassword(auth, normalized, password);
    return { success: true, user: userCredential.user };
  } catch (error: any) {
    return { success: false, error: error.message, code: error.code };
  }
};

export const resetPassword = async (email: string) => {
  try {
    const normalized = sanitizeEmail(email);
    const emailErr = getEmailError(normalized);
    if (emailErr) {
      return { success: false, error: emailErr, code: 'app/invalid-email' };
    }

    await sendPasswordResetEmail(auth, normalized);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message, code: error.code };
  }
};

// Funciones de Base de Datos - Usuarios
export const createUserProfile = async (userId: string, userData: any) => {
  try {
    const userRef = doc(db, 'users', userId);
    const existing = await getDoc(userRef);
    const payload: Record<string, unknown> = {
      ...userData,
      updatedAt: Timestamp.now(),
    };
    if (!existing.exists()) {
      payload.createdAt = Timestamp.now();
    }
    // merge: no borrar role ni otros campos (p. ej. cuenta admin)
    await setDoc(userRef, payload, { merge: true });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message, code: error.code };
  }
};

export const getUserProfile = async (userId: string) => {
  try {
    const userRef = doc(db, 'users', userId);
    const userDoc = await getDoc(userRef);
    
    if (userDoc.exists()) {
      return { success: true, data: userDoc.data() };
    } else {
      return { success: false, error: 'Usuario no encontrado' };
    }
  } catch (error: any) {
    return { success: false, error: error.message, code: error.code };
  }
};

/** Colección auxiliar: doc id = `cedula_V-123` o `phone_+58_412...`, datos = { uid } */
const PROFILE_UNIQUE_KEYS = 'profileUniqueKeys';

export function profileUniqueDocId(field: string, value: string): string {
  const v = String(value).trim().replace(/\//g, '_').replace(/\s+/g, '_');
  const id = `${field}_${v}`;
  return id.length <= 800 ? id : `${field}_${v.slice(0, 750)}`;
}

async function readUniqueKeyOwner(field: string, value: string): Promise<string | null> {
  const ref = doc(db, PROFILE_UNIQUE_KEYS, profileUniqueDocId(field, value));
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const uid = snap.data()?.uid;
  return typeof uid === 'string' ? uid : null;
}

/** Elimina clave de unicidad si el dueño ya no tiene documento en `users` (evita falsos "ya registrado"). */
async function deleteStaleProfileUniqueKey(field: string, value: string): Promise<void> {
  const keyRef = doc(db, PROFILE_UNIQUE_KEYS, profileUniqueDocId(field, value));
  try {
    await deleteDoc(keyRef);
  } catch (e) {
    console.warn('[profileUniqueKeys] No se pudo borrar clave huérfana (¿reglas publicadas?):', e);
  }
}

/**
 * True si otro usuario ya tiene este valor. No lee `users/{otroUid}` (denegado por reglas);
 * si la clave parece huérfana, intenta borrarla (permitido cuando no existe users/{uid}).
 */
async function isUniqueValueTakenByOther(
  field: string,
  value: string,
  currentUserId: string
): Promise<boolean> {
  let owner = await readUniqueKeyOwner(field, value);
  if (owner == null || owner === currentUserId) return false;

  await deleteStaleProfileUniqueKey(field, value);
  owner = await readUniqueKeyOwner(field, value);
  return owner != null && owner !== currentUserId;
}

export const updateUserProfile = async (userId: string, userData: any) => {
  try {
    const userRef = doc(db, 'users', userId);
    const beforeSnap = await getDoc(userRef);

    if (!beforeSnap.exists()) {
      const uniqueFields = ['cedula', 'phone'] as const;
      for (const f of uniqueFields) {
        if (!(f in userData)) continue;
        const newVal = userData[f] == null ? '' : String(userData[f]).trim();
        if (!newVal) continue;
        if (await isUniqueValueTakenByOther(f, newVal, userId)) {
          return {
            success: false,
            error:
              f === 'cedula'
                ? 'Esta cédula ya está registrada en otra cuenta.'
                : 'Este teléfono ya está asociado a otra cuenta.',
            code: 'unique-violation',
          };
        }
      }

      const batch = writeBatch(db);
      batch.set(userRef, {
        ...userData,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });

      for (const f of uniqueFields) {
        if (!(f in userData)) continue;
        const newVal = userData[f] == null ? '' : String(userData[f]).trim();
        if (!newVal) continue;
        batch.set(doc(db, PROFILE_UNIQUE_KEYS, profileUniqueDocId(f, newVal)), { uid: userId });
      }

      await batch.commit();
      return { success: true };
    }

    const prev = beforeSnap.data() as Record<string, any>;

    const uniqueFields = ['cedula', 'phone'] as const;

    for (const f of uniqueFields) {
      if (!(f in userData)) continue;
      const raw = userData[f];
      const newVal = raw == null ? '' : String(raw).trim();
      if (!newVal) continue;
      if (await isUniqueValueTakenByOther(f, newVal, userId)) {
        return {
          success: false,
          error:
            f === 'cedula'
              ? 'Esta cédula ya está registrada en otra cuenta.'
              : 'Este teléfono ya está asociado a otra cuenta.',
          code: 'unique-violation',
        };
      }
    }

    const batch = writeBatch(db);
    batch.update(userRef, {
      ...userData,
      updatedAt: Timestamp.now(),
    });

    for (const f of uniqueFields) {
      if (!(f in userData)) continue;
      const newValRaw = userData[f];
      const newVal = newValRaw == null ? '' : String(newValRaw).trim();
      const oldVal = prev[f] != null ? String(prev[f]).trim() : '';
      const oldId = oldVal ? profileUniqueDocId(f, oldVal) : null;
      const newId = newVal ? profileUniqueDocId(f, newVal) : null;

      if (oldId && oldId !== newId) {
        batch.delete(doc(db, PROFILE_UNIQUE_KEYS, oldId));
      }
      if (newId) {
        const keyRef = doc(db, PROFILE_UNIQUE_KEYS, newId);
        const ks = await getDoc(keyRef);
        if (!ks.exists()) {
          batch.set(keyRef, { uid: userId });
        } else if (ks.data()?.uid !== userId) {
          return {
            success: false,
            error:
              f === 'cedula'
                ? 'Esta cédula ya está registrada en otra cuenta.'
                : 'Este teléfono ya está asociado a otra cuenta.',
            code: 'unique-violation',
          };
        }
      }
    }

    await batch.commit();
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message, code: error.code };
  }
};

/**
 * Comprueba si cédula o teléfono ya están tomados (colección profileUniqueKeys).
 * Nota: no usar consultas sobre `users` con las reglas actuales — Firestore las deniega y antes
 * eso se confundía con "ya registrado".
 */
export const checkUniqueField = async (field: string, value: string, excludeUserId: string = '') => {
  if (field !== 'cedula' && field !== 'phone') {
    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where(field, '==', value));
      const snap = await getDocs(q);
      let existsByOthers = false;
      snap.forEach((d) => {
        if (d.id !== excludeUserId) existsByOthers = true;
      });
      return { success: true, isUnique: !existsByOthers };
    } catch (error: any) {
      console.error('Error validando unicidad:', error);
      return { success: false, error: error.message, isUnique: false };
    }
  }

  try {
    const taken = await isUniqueValueTakenByOther(field, value, excludeUserId);
    return { success: true, isUnique: !taken };
  } catch (error: any) {
    console.error('Error validando unicidad (profileUniqueKeys):', error);
    return { success: false, error: error.message, isUnique: false };
  }
};

/** Padel Urbe: dos pistas; el hueco solo está lleno si las dos están reservadas (mismo día y franja). */
export function isDualPadelVenue(courtName: string): boolean {
  return courtName.includes('Urbe');
}

/**
 * Compara el día del campo `date` ("Lun 12 | 07:00 - 08:30 AM") con el selector ("Lun 12").
 * No usar `includes`: "Lun 10" contiene "Lun 1" y mezcla días distintos.
 */
export function bookingDateMatchesDayPrefix(bookingDate: unknown, dayPrefix: string): boolean {
  if (typeof bookingDate !== 'string' || !dayPrefix) return false;
  const head = bookingDate.split(' | ')[0]?.trim() ?? '';
  return head === dayPrefix.trim();
}

/** Normaliza identificador de pista para agrupar (Cancha 1 / Cancha 1 / espacios). */
function normalizeCourtSlotKey(courtNumber: unknown): string {
  if (courtNumber == null) return '';
  const s = String(courtNumber).trim().toLowerCase();
  if (!s) return '';
  const digits = s.replace(/\D/g, '');
  if (/cancha|court|pista/.test(s) && digits.length > 0) return `court:${digits}`;
  if (digits === '1' || digits === '2') return `court:${digits}`;
  return `court:${s}`;
}

function sameNormalizedCourt(a: unknown, b: unknown): boolean {
  const ka = normalizeCourtSlotKey(a);
  const kb = normalizeCourtSlotKey(b);
  return ka !== '' && ka === kb;
}

/** Solo reservas activas bloquean disponibilidad de horarios. */
function isBookingActiveStatus(status: unknown): boolean {
  return status === 'pending' || status === 'upcoming';
}

export type CourtSlotBlock = {
  id: string;
  courtName: string;
  datePrefix: string;
  timeSlot: string;
  reason: string;
  courtNumber?: string;
  createdBy: string;
  createdAt: ReturnType<typeof Timestamp.now>;
};

function parseBookingDateParts(fullDate: string): { datePrefix: string; timeSlot: string } | null {
  const parsed = extractTimeSlotsFromDateField(fullDate);
  if (!parsed) return null;
  return { datePrefix: parsed.datePrefix, timeSlot: parsed.slots[0] };
}

function getBookingTimeSlots(data: { date?: unknown; timeSlots?: unknown }): string[] {
  if (Array.isArray(data.timeSlots)) {
    return data.timeSlots.filter((slot): slot is string => typeof slot === 'string' && slot.trim().length > 0);
  }
  const parsed = extractTimeSlotsFromDateField(String(data.date || ''));
  return parsed?.slots ?? [];
}

function bookingCoversTimeSlot(
  data: { date?: unknown; timeSlots?: unknown },
  dayPrefix: string,
  timeSlot: string
): boolean {
  if (!bookingDateMatchesDayPrefix(data.date, dayPrefix)) return false;
  return getBookingTimeSlots(data).includes(timeSlot);
}

function bookingConflictsWithActiveReservation(
  data: Record<string, unknown>,
  courtName: string,
  dayPrefix: string,
  timeSlot: string,
  courtNumber: string | undefined,
  dualPadel: boolean,
  sportType?: string
): boolean {
  if (!isBookingActiveStatus(data.status)) return false;
  if (data.courtName !== courtName) return false;
  if (!bookingCoversTimeSlot(data, dayPrefix, timeSlot)) return false;

  const multiSport = isMultiSportVenue(courtName);

  if (multiSport && sportType) {
    return bookingBlocksSport(data.sportType, sportType);
  }

  if (
    courtNumber &&
    data.courtNumber != null &&
    String(data.courtNumber).trim() !== '' &&
    sameNormalizedCourt(data.courtNumber, courtNumber)
  ) {
    return true;
  }

  if (!courtNumber && !sportType) {
    return true;
  }

  return !dualPadel && !multiSport;
}

function courtSlotBlockDocId(
  courtName: string,
  datePrefix: string,
  timeSlot: string,
  courtNumber?: string
): string {
  return `${courtName}__${datePrefix}__${timeSlot}__${courtNumber || 'all'}`
    .replace(/[/\\|\s:]+/g, '_')
    .slice(0, 300);
}

async function fetchCourtSlotBlocksForCourtDay(
  courtName: string,
  datePrefix: string
): Promise<CourtSlotBlock[]> {
  const ref = collection(db, 'courtSlotBlocks');
  const q = query(ref, where('courtName', '==', courtName), where('datePrefix', '==', datePrefix));
  const snap = await getDocs(q);
  const blocks: CourtSlotBlock[] = [];
  snap.forEach((d) => {
    blocks.push({ id: d.id, ...d.data() } as CourtSlotBlock);
  });
  return blocks;
}

function padelLabelFromCourtNumber(courtNumber: unknown): string | null {
  const k = normalizeCourtSlotKey(courtNumber);
  if (k === 'court:1') return 'Cancha 1';
  if (k === 'court:2') return 'Cancha 2';
  return null;
}

function isSlotFullyBlockedByAdmin(
  blocks: CourtSlotBlock[],
  timeSlot: string,
  dualPadel: boolean
): { blocked: boolean; reason?: string } {
  const slotBlocks = blocks.filter((b) => b.timeSlot === timeSlot);
  if (slotBlocks.length === 0) return { blocked: false };

  const venueWide = slotBlocks.find((b) => !b.courtNumber || String(b.courtNumber).trim() === '');
  if (venueWide) return { blocked: true, reason: venueWide.reason };

  if (!dualPadel) {
    return { blocked: true, reason: slotBlocks[0].reason };
  }

  const blockedCourts = new Set<string>();
  for (const b of slotBlocks) {
    const label = padelLabelFromCourtNumber(b.courtNumber);
    if (label) blockedCourts.add(label);
  }
  if (blockedCourts.size >= 2) {
    return { blocked: true, reason: slotBlocks.map((b) => b.reason).join(' · ') };
  }
  return { blocked: false };
}

function isCourtBlockedByAdmin(
  blocks: CourtSlotBlock[],
  timeSlot: string,
  courtNumber?: string
): { blocked: boolean; reason?: string } {
  const slotBlocks = blocks.filter((b) => b.timeSlot === timeSlot);
  if (slotBlocks.length === 0) return { blocked: false };

  for (const block of slotBlocks) {
    if (!block.courtNumber || String(block.courtNumber).trim() === '') {
      return { blocked: true, reason: block.reason };
    }
    if (courtNumber && sameNormalizedCourt(block.courtNumber, courtNumber)) {
      return { blocked: true, reason: block.reason };
    }
  }
  return { blocked: false };
}

/**
 * Para Padel Urbe: qué pistas ("Cancha 1" / "Cancha 2") ya tienen reserva activa o bloqueo admin
 * en el mismo `date` que guarda la app (ej. "Lun 12 | 07:00 - 08:30 AM").
 */
export async function getOccupiedPadelCourtLabelsAtDate(
  courtName: string,
  fullDateSlot: string
): Promise<{
  success: boolean;
  occupiedLabels: string[];
  blockReasons: Record<string, string>;
  error?: string;
}> {
  if (!isDualPadelVenue(courtName) || !fullDateSlot.trim()) {
    return { success: true, occupiedLabels: [], blockReasons: {} };
  }
  try {
    const parsed = extractTimeSlotsFromDateField(fullDateSlot);
    if (!parsed) {
      return { success: true, occupiedLabels: [], blockReasons: {} };
    }

    const bookingsRef = collection(db, 'bookings');
    const q = query(bookingsRef, where('courtName', '==', courtName));
    const snap = await getDocs(q);
    const labels = new Set<string>();
    const blockReasons: Record<string, string> = {};
    const blocks = await fetchCourtSlotBlocksForCourtDay(courtName, parsed.datePrefix);

    for (const timeSlot of parsed.slots) {
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (!isBookingActiveStatus(data.status)) return;
        if (!bookingCoversTimeSlot(data, parsed.datePrefix, timeSlot)) return;
        const label = padelLabelFromCourtNumber(data.courtNumber);
        if (label) labels.add(label);
      });

      for (const block of blocks) {
        if (block.timeSlot !== timeSlot) continue;
        if (!block.courtNumber || String(block.courtNumber).trim() === '') {
          labels.add('Cancha 1');
          labels.add('Cancha 2');
          blockReasons['Cancha 1'] = block.reason;
          blockReasons['Cancha 2'] = block.reason;
        } else {
          const label = padelLabelFromCourtNumber(block.courtNumber);
          if (label) {
            labels.add(label);
            blockReasons[label] = block.reason;
          }
        }
      }
    }

    return { success: true, occupiedLabels: [...labels], blockReasons };
  } catch (error: any) {
    return { success: false, occupiedLabels: [], blockReasons: {}, error: error.message };
  }
}

export const createCourtSlotBlock = async (data: {
  courtName: string;
  datePrefix: string;
  timeSlot: string;
  reason: string;
  courtNumber?: string;
  createdBy: string;
}) => {
  try {
    const reason = String(data.reason || '').trim();
    if (reason.length < 3) {
      return { success: false, error: 'Indica un motivo de al menos 3 caracteres.' };
    }
    const id = courtSlotBlockDocId(
      data.courtName,
      data.datePrefix,
      data.timeSlot,
      data.courtNumber
    );
    const ref = doc(db, 'courtSlotBlocks', id);
    await setDoc(ref, {
      courtName: data.courtName,
      datePrefix: data.datePrefix,
      timeSlot: data.timeSlot,
      reason,
      ...(data.courtNumber ? { courtNumber: data.courtNumber } : {}),
      createdBy: data.createdBy,
      createdAt: Timestamp.now(),
    });
    return { success: true, id };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const deleteCourtSlotBlock = async (blockId: string) => {
  try {
    await deleteDoc(doc(db, 'courtSlotBlocks', blockId));
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const getAllCourtSlotBlocks = async () => {
  try {
    const ref = collection(db, 'courtSlotBlocks');
    const snap = await getDocs(ref);
    const blocks: CourtSlotBlock[] = [];
    snap.forEach((d) => {
      blocks.push({ id: d.id, ...d.data() } as CourtSlotBlock);
    });
    blocks.sort((a, b) => {
      const ta = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const tb = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    return { success: true, data: blocks };
  } catch (error: any) {
    return { success: false, data: [] as CourtSlotBlock[], error: error.message };
  }
};

// Funciones de Base de Datos - Reservas
export const checkCourtAvailability = async (
  courtName: string,
  date: string,
  courtNumber?: string,
  sportType?: string
) => {
  try {
    const parsed = extractTimeSlotsFromDateField(date);
    if (!parsed || parsed.slots.length === 0) {
      return { success: false, error: 'Fecha u horario inválido.' };
    }

    const blocks = await fetchCourtSlotBlocksForCourtDay(courtName, parsed.datePrefix);
    for (const timeSlot of parsed.slots) {
      const blockCheck = isCourtBlockedByAdmin(blocks, timeSlot, courtNumber);
      if (blockCheck.blocked) {
        return {
          success: true,
          isAvailable: false,
          blockReason: blockCheck.reason || 'Horario no disponible.',
        };
      }
    }

    const bookingsRef = collection(db, 'bookings');
    const q = query(bookingsRef, where('courtName', '==', courtName));
    const snap = await getDocs(q);
    const dualPadel = isDualPadelVenue(courtName);

    for (const timeSlot of parsed.slots) {
      let isTaken = false;
      snap.forEach((docSnap) => {
        if (isTaken) return;
        if (
          bookingConflictsWithActiveReservation(
            docSnap.data(),
            courtName,
            parsed.datePrefix,
            timeSlot,
            courtNumber,
            dualPadel,
            sportType
          )
        ) {
          isTaken = true;
        }
      });
      if (isTaken) {
        return { success: true, isAvailable: false };
      }
    }

    return { success: true, isAvailable: true };
  } catch (error: any) {
    console.error("Error de Reglas leyendo bookings:", error);
    return { success: false, error: error.message }; 
  }
};

// Devuelve horarios no disponibles para la UI (misma lógica que checkCourtAvailability para pádel doble).
export const getBookedSlots = async (
  courtName: string,
  dateString: string,
  options?: { dualPadelCourts?: boolean; courtNumber?: string; sportType?: string }
): Promise<{ success: boolean; slots: string[]; blockedSlots: Record<string, string>; error?: string }> => {
  try {
    const bookingsRef = collection(db, 'bookings');
    // date en bookings almacena el string completo "Lun 12 | 07:00 - 08:30 AM"
    // Buscamos cualquier booking cuyo campo date empiece con el dateString dado
    const q = query(bookingsRef, where('courtName', '==', courtName));
    const snap = await getDocs(q);

    const dualPadel = options?.dualPadelCourts ?? isDualPadelVenue(courtName);
    const multiSport = isMultiSportVenue(courtName);
    const adminBlocks = await fetchCourtSlotBlocksForCourtDay(courtName, dateString);
    const blockedSlots: Record<string, string> = {};

    if (multiSport && options?.sportType) {
      const targetSport = options.sportType;
      const occupiedSlots: string[] = [];

      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (!isBookingActiveStatus(data.status)) return;
        if (!bookingDateMatchesDayPrefix(data.date, dateString)) return;

        for (const timeSlot of getBookingTimeSlots(data)) {
          if (bookingBlocksSport(data.sportType, targetSport)) {
            occupiedSlots.push(timeSlot);
          }
        }
      });

      for (const timeSlot of new Set(adminBlocks.map((b) => b.timeSlot))) {
        const fullBlock = isSlotFullyBlockedByAdmin(adminBlocks, timeSlot, false);
        if (fullBlock.blocked && fullBlock.reason) {
          blockedSlots[timeSlot] = fullBlock.reason;
        }
      }

      return { success: true, slots: [...new Set(occupiedSlots)], blockedSlots };
    }

    if (!dualPadel) {
      const occupiedSlots: string[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (!isBookingActiveStatus(data.status)) return;
        if (!bookingDateMatchesDayPrefix(data.date, dateString)) return;
        occupiedSlots.push(...getBookingTimeSlots(data));
      });

      for (const timeSlot of new Set(adminBlocks.map((b) => b.timeSlot))) {
        const fullBlock = isSlotFullyBlockedByAdmin(adminBlocks, timeSlot, false);
        if (fullBlock.blocked && fullBlock.reason) {
          blockedSlots[timeSlot] = fullBlock.reason;
        }
      }

      return { success: true, slots: [...new Set(occupiedSlots)], blockedSlots };
    }

    if (dualPadel && options?.courtNumber) {
      const targetCourt = options.courtNumber;
      const occupiedSlots: string[] = [];

      snap.forEach((docSnap) => {
        const data = docSnap.data();
        if (!isBookingActiveStatus(data.status)) return;
        if (!bookingDateMatchesDayPrefix(data.date, dateString)) return;

        for (const timeSlot of getBookingTimeSlots(data)) {
          if (
            data.courtNumber != null &&
            String(data.courtNumber).trim() !== '' &&
            sameNormalizedCourt(data.courtNumber, targetCourt)
          ) {
            occupiedSlots.push(timeSlot);
          }
        }
      });

      for (const timeSlot of new Set(adminBlocks.map((b) => b.timeSlot))) {
        const blockCheck = isCourtBlockedByAdmin(adminBlocks, timeSlot, targetCourt);
        if (blockCheck.blocked && blockCheck.reason) {
          blockedSlots[timeSlot] = blockCheck.reason;
        }
      }

      return { success: true, slots: [...new Set(occupiedSlots)], blockedSlots };
    }

    // Padel Urbe (2 pistas): ocupado en UI solo si hay 2 pistas distintas reservadas en esa franja y día.
    // Sin courtNumber: cuenta como una pista desconocida "(sin pista)" — sola no bloquea la franja completa.
    const slotToCourts = new Map<string, Set<string>>();

    snap.forEach((docSnap) => {
      const data = docSnap.data();
      if (!isBookingActiveStatus(data.status)) return;
      if (!bookingDateMatchesDayPrefix(data.date, dateString)) return;
      for (const timeSlot of getBookingTimeSlots(data)) {
        const key = normalizeCourtSlotKey(data.courtNumber) || '(sin pista)';
        if (!slotToCourts.has(timeSlot)) slotToCourts.set(timeSlot, new Set());
        slotToCourts.get(timeSlot)!.add(key);
      }
    });

    const occupied = new Set<string>();
    slotToCourts.forEach((courts, slot) => {
      if (courts.size >= 2) occupied.add(slot);
    });

    const uniqueTimeSlots = new Set(adminBlocks.map((b) => b.timeSlot));
    uniqueTimeSlots.forEach((timeSlot) => {
      const fullBlock = isSlotFullyBlockedByAdmin(adminBlocks, timeSlot, true);
      if (fullBlock.blocked && fullBlock.reason) {
        blockedSlots[timeSlot] = fullBlock.reason;
      }
    });

    return { success: true, slots: [...occupied], blockedSlots };
  } catch (error: any) {
    console.error("Error obteniendo slots ocupados:", error);
    return { success: false, slots: [], blockedSlots: {}, error: error.message };
  }
};

// Obtener una reserva por ID
export const getBookingById = async (bookingId: string) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    const snap = await getDoc(bookingRef);
    if (snap.exists()) {
      return { success: true, data: { id: snap.id, ...snap.data() } };
    }
    return { success: false, error: 'Reserva no encontrada' };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

// Obtener tasa BCV desde API pública con fallback
export const getBcvRate = async (): Promise<number> => {
  const { fetchBcvRate } = await import('../lib/bcvRate');
  const { rate } = await fetchBcvRate();
  return rate;
};

export const createBooking = async (bookingData: any) => {
  try {
    const bookingsRef = collection(db, 'bookings');
    const docRef = await addDoc(bookingsRef, {
      ...bookingData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    return { success: true, id: docRef.id };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const getUserBookings = async (userId: string) => {
  try {
    const bookingsRef = collection(db, 'bookings');
    const q = query(bookingsRef, where('userId', '==', userId));
    const querySnapshot = await getDocs(q);
    
    const bookings: any[] = [];
    querySnapshot.forEach((doc) => {
      bookings.push({ id: doc.id, ...doc.data() });
    });
    
    return { success: true, data: bookings };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const updateBookingStatus = async (bookingId: string, status: string) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    await updateDoc(bookingRef, {
      status,
      updatedAt: Timestamp.now()
    });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const deleteBooking = async (bookingId: string) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    await deleteDoc(bookingRef);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

/** Elimina todas las reservas (incluye comprobantes en Firestore). Solo admin. */
export const deleteAllBookingsAdmin = async () => {
  try {
    const snap = await getDocs(collection(db, 'bookings'));
    if (snap.empty) {
      return { success: true, deleted: 0 };
    }

    let deleted = 0;
    let batch = writeBatch(db);
    let ops = 0;

    for (const bookingDoc of snap.docs) {
      batch.delete(bookingDoc.ref);
      ops += 1;
      deleted += 1;
      if (ops >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }
    if (ops > 0) {
      await batch.commit();
    }

    return { success: true, deleted };
  } catch (error: any) {
    return { success: false, error: firestoreAdminErrorMessage(error), deleted: 0 };
  }
};

// ─────────────────────────────────────────────
// FUNCIONES DE ADMINISTRADOR
// ─────────────────────────────────────────────

// Obtener TODAS las reservas pendientes de pago (todas las canchas)
export const getAllPendingBookings = async () => {
  try {
    const bookingsRef = collection(db, 'bookings');
    const q = query(bookingsRef, where('status', '==', 'pending'));
    const snap = await getDocs(q);
    const bookings: any[] = [];
    snap.forEach((d) => bookings.push({ id: d.id, ...d.data() }));
    // Ordenar por fecha de creación (más recientes primero)
    bookings.sort((a, b) => {
      const ta = a.createdAt?.seconds || 0;
      const tb = b.createdAt?.seconds || 0;
      return tb - ta;
    });
    return { success: true, data: bookings };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
};

// Obtener TODAS las reservas (con filtro opcional de cancha)
export const getAllBookingsAdmin = async (courtFilter?: string) => {
  try {
    const bookingsRef = collection(db, 'bookings');
    const q = courtFilter
      ? query(bookingsRef, where('courtName', '==', courtFilter))
      : query(bookingsRef);
    const snap = await getDocs(q);
    const bookings: any[] = [];
    snap.forEach((d) => bookings.push({ id: d.id, ...d.data() }));
    bookings.sort((a, b) => {
      const ta = a.createdAt?.seconds || 0;
      const tb = b.createdAt?.seconds || 0;
      return tb - ta;
    });
    return { success: true, data: bookings };
  } catch (error: any) {
    return { success: false, error: error.message, data: [] };
  }
};

function firestoreAdminErrorMessage(error: { code?: string; message?: string }): string {
  if (error.code === 'permission-denied') {
    return (
      'Firebase no permite esta acción. En la consola de Firebase abre Firestore → Reglas, ' +
      'publica el contenido actualizado de FIRESTORE_RULES.txt (incluye el correo admin) ' +
      'o añade role: "admin" en users/{tu UID}.'
    );
  }
  return error.message || 'Error desconocido';
}

// Aprobar una reserva pendiente → pasa a 'upcoming'
export const approveBooking = async (bookingId: string, adminNote?: string) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    const snap = await getDoc(bookingRef);
    if (!snap.exists()) {
      return { success: false, error: 'Reserva no encontrada' };
    }
    const data = snap.data();
    const note = adminNote || 'Pago verificado';

    await updateDoc(bookingRef, {
      status: 'upcoming',
      adminNote: note,
      approvedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    if (typeof data.userEmail === 'string' && data.userEmail.trim()) {
      try {
        await sendBookingApprovedEmail({
          toEmail: data.userEmail,
          userName: typeof data.userName === 'string' ? data.userName : undefined,
          courtName: typeof data.courtName === 'string' ? data.courtName : 'Cancha',
          bookingDate: typeof data.date === 'string' ? data.date : '',
          adminNote: note,
        });
      } catch (emailErr) {
        console.warn('[approveBooking] No se pudo enviar el correo:', emailErr);
      }
    }

    return {
      success: true,
      booking: { id: bookingId, ...data, status: 'upcoming', adminNote: note },
    };
  } catch (error: any) {
    return { success: false, error: firestoreAdminErrorMessage(error), code: error.code };
  }
};

// Rechazar una reserva pendiente → pasa a 'cancelled'
export const rejectBooking = async (bookingId: string, reason?: string) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    const snap = await getDoc(bookingRef);
    if (!snap.exists()) {
      return { success: false, error: 'Reserva no encontrada' };
    }
    const data = snap.data();
    const note = reason || 'Comprobante inválido';

    await updateDoc(bookingRef, {
      status: 'cancelled',
      adminNote: note,
      rejectedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });

    if (typeof data.userEmail === 'string' && data.userEmail.trim()) {
      try {
        await sendBookingRejectedEmail({
          toEmail: data.userEmail,
          userName: typeof data.userName === 'string' ? data.userName : undefined,
          courtName: typeof data.courtName === 'string' ? data.courtName : 'Cancha',
          bookingDate: typeof data.date === 'string' ? data.date : '',
          adminNote: note,
        });
      } catch (emailErr) {
        console.warn('[rejectBooking] No se pudo enviar el correo:', emailErr);
      }
    }

    return { success: true };
  } catch (error: any) {
    return { success: false, error: firestoreAdminErrorMessage(error), code: error.code };
  }
};

// Confirmar llegada del jugador (check-in en cancha) sin cambiar el estado de la reserva
export const markBookingCheckedInByAdmin = async (
  bookingId: string,
  adminNote?: string
) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    const snap = await getDoc(bookingRef);
    if (!snap.exists()) {
      return { success: false, error: 'Reserva no encontrada' };
    }

    const note = adminNote || 'Jugador en cancha. Check-in confirmado por administrador.';

    await updateDoc(bookingRef, {
      checkInAt: Timestamp.now(),
      checkInBy: 'admin',
      checkInConfirmed: true,
      adminCheckInNote: note,
      updatedAt: Timestamp.now(),
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: firestoreAdminErrorMessage(error), code: error.code };
  }
};

// Cerrar reserva desde admin cuando termina el turno (normalmente después de check-in)
export const markBookingCompletedByAdmin = async (
  bookingId: string,
  adminNote?: string
) => {
  try {
    const bookingRef = doc(db, 'bookings', bookingId);
    const snap = await getDoc(bookingRef);
    if (!snap.exists()) {
      return { success: false, error: 'Reserva no encontrada' };
    }

    const data = snap.data();
    if (data.status === 'completed') {
      return { success: true };
    }
    if (data.status === 'cancelled') {
      return { success: false, error: 'La reserva está cancelada y no se puede finalizar.' };
    }

    const note = adminNote || 'Partido finalizado por administrador.';
    await updateDoc(bookingRef, {
      status: 'completed',
      completedAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
      adminNote: note,
    });

    return { success: true };
  } catch (error: any) {
    return { success: false, error: firestoreAdminErrorMessage(error), code: error.code };
  }
};

// Borrar todas las reservas (solo funciona con sesión admin por reglas de Firestore)
export const clearAllBookingsByAdmin = async () => {
  try {
    const bookingsRef = collection(db, 'bookings');
    const snap = await getDocs(bookingsRef);
    if (snap.empty) return { success: true, deleted: 0 };

    const docs = snap.docs;
    const chunkSize = 400;
    let deleted = 0;

    for (let i = 0; i < docs.length; i += chunkSize) {
      const batch = writeBatch(db);
      const chunk = docs.slice(i, i + chunkSize);
      for (const d of chunk) {
        batch.delete(d.ref);
      }
      await batch.commit();
      deleted += chunk.length;
    }

    return { success: true, deleted };
  } catch (error: any) {
    return { success: false, error: firestoreAdminErrorMessage(error), code: error.code };
  }
};

// Asignar rol a un usuario (admin / user)
export const setUserRole = async (userId: string, role: 'admin' | 'user') => {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, { role, updatedAt: Timestamp.now() });
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

// ─────────────────────────────────────────────
// FUNCIONES DE BASE DE DATOS - CANCHAS
// ─────────────────────────────────────────────
export const getCourts = async () => {
  try {
    const courtsRef = collection(db, 'courts');
    const querySnapshot = await getDocs(courtsRef);
    const courts: any[] = [];
    querySnapshot.forEach((doc) => {
      courts.push({ id: doc.id, ...doc.data() });
    });
    return { success: true, data: courts };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export const createCourt = async (courtData: any) => {
  try {
    const courtsRef = collection(db, 'courts');
    const docRef = await addDoc(courtsRef, {
      ...courtData,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now()
    });
    return { success: true, id: docRef.id };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
};

export default app;
