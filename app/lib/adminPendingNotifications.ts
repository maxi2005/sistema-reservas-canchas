import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureNotificationPermission, scheduleLocalNotification } from './notifications';

const SEEN_IDS_KEY = '@sportbook_admin_seen_pending_ids';
const INITIAL_SEED_KEY = '@sportbook_admin_pending_initial_seed';

function adminPendingNotificationId(bookingId: string) {
  return `admin-pending-${bookingId}`;
}

async function loadSeenIds(): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(SEEN_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id) => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

async function saveSeenIds(ids: Set<string>): Promise<void> {
  try {
    await AsyncStorage.setItem(SEEN_IDS_KEY, JSON.stringify([...ids]));
  } catch {
    // ignorar
  }
}

async function hasCompletedInitialSeed(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(INITIAL_SEED_KEY)) === '1';
  } catch {
    return false;
  }
}

async function markInitialSeedDone(): Promise<void> {
  try {
    await AsyncStorage.setItem(INITIAL_SEED_KEY, '1');
  } catch {
    // ignorar
  }
}

export async function notifyAdminNewPendingBooking(
  bookingId: string,
  data: Record<string, unknown>
): Promise<void> {
  if (!bookingId) return;

  const granted = await ensureNotificationPermission();
  if (!granted) return;

  const userName =
    typeof data.userName === 'string' && data.userName.trim()
      ? data.userName.trim()
      : 'Un usuario';
  const courtName =
    typeof data.courtName === 'string' && data.courtName.trim()
      ? data.courtName.trim()
      : 'Cancha';
  const dateLabel =
    typeof data.date === 'string' ? data.date.split(' | ')[0] || data.date : '';
  const price =
    typeof data.price === 'number'
      ? data.price === 0
        ? 'GRATIS'
        : `$${data.price}`
      : '';

  const details = [courtName, dateLabel, price].filter(Boolean).join(' · ');
  const hasCarnets = Boolean(
    (data.studentData as { carnetPhoto?: string; companionCarnets?: string[] } | undefined)?.carnetPhoto ||
    ((data.studentData as { companionCarnets?: string[] } | undefined)?.companionCarnets?.length ?? 0) > 0
  );

  await scheduleLocalNotification({
    identifier: adminPendingNotificationId(bookingId),
    title: 'Nueva reserva pendiente',
    body: `${userName} — ${details}. ${hasCarnets ? 'Revisa los carnets en el panel admin.' : 'Revisa el comprobante en el panel admin.'}`,
    data: { type: 'admin_pending', bookingId },
    trigger: null,
  });
}

export type PendingBookingDoc = {
  id: string;
  data: Record<string, unknown>;
};

/**
 * Procesa el listado actual de pendientes: avisa solo las que el admin aún no ha "visto".
 */
export async function processPendingBookingsSnapshot(
  docs: PendingBookingDoc[]
): Promise<void> {
  const seen = await loadSeenIds();
  const currentIds = new Set(docs.map((d) => d.id));
  const seeded = await hasCompletedInitialSeed();

  if (!seeded) {
    docs.forEach((d) => seen.add(d.id));
    await saveSeenIds(seen);
    await markInitialSeedDone();
    return;
  }

  for (const doc of docs) {
    if (seen.has(doc.id)) continue;
    await notifyAdminNewPendingBooking(doc.id, doc.data);
    seen.add(doc.id);
  }

  for (const id of [...seen]) {
    if (!currentIds.has(id)) seen.delete(id);
  }

  await saveSeenIds(seen);
}

export async function handlePendingBookingAdded(
  bookingId: string,
  data: Record<string, unknown>
): Promise<void> {
  const seen = await loadSeenIds();
  if (seen.has(bookingId)) return;

  const seeded = await hasCompletedInitialSeed();
  if (!seeded) {
    seen.add(bookingId);
    await saveSeenIds(seen);
    await markInitialSeedDone();
    return;
  }

  await notifyAdminNewPendingBooking(bookingId, data);
  seen.add(bookingId);
  await saveSeenIds(seen);
}

export async function handlePendingBookingRemoved(bookingId: string): Promise<void> {
  const seen = await loadSeenIds();
  if (!seen.delete(bookingId)) return;
  await saveSeenIds(seen);
}
