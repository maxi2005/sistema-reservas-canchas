/** Minutos después del fin del turno antes de marcarla completada sola. */
export const AUTO_COMPLETE_GRACE_MINUTES = 15;

/** Horas antes del turno en que aún se puede cancelar gratis (solo upcoming). */
export const CANCEL_MIN_HOURS_BEFORE = 1;

/** Horas antes del turno para el recordatorio local. */
export const REMINDER_HOURS_BEFORE = 2;

const DAY_ABBR: Record<string, number> = {
  dom: 0,
  lun: 1,
  mar: 2,
  mié: 3,
  mie: 3,
  jue: 4,
  vie: 5,
  sáb: 6,
  sab: 6,
};

function parseMeridianHour(hour12: number, meridian: string): number {
  const m = meridian.toUpperCase();
  if (m === 'AM') return hour12 === 12 ? 0 : hour12;
  return hour12 === 12 ? 12 : hour12 + 12;
}

/** Extrae la franja horaria del campo date (ej. "Lun 14 | 07:00 - 08:30 PM"). */
export function extractTimeRangeFromBookingDate(dateField: unknown): string | null {
  if (typeof dateField !== 'string' || !dateField.trim()) return null;
  const parts = dateField.split(' | ');
  if (parts.length >= 2) return parts.slice(1).join(' | ').trim();
  const inline = dateField.match(/\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/);
  return inline ? dateField.trim() : null;
}

function resolveCalendarDay(dayNum: number, reference: Date): Date {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  let candidate = new Date(year, month, dayNum, 12, 0, 0, 0);
  const diffMs = candidate.getTime() - reference.getTime();
  const fifteenDays = 15 * 24 * 60 * 60 * 1000;

  if (diffMs > fifteenDays) {
    candidate = new Date(year, month - 1, dayNum, 12, 0, 0, 0);
  } else if (diffMs < -fifteenDays) {
    candidate = new Date(year, month + 1, dayNum, 12, 0, 0, 0);
  }
  return candidate;
}

function parseSlotRange(booking: { date?: unknown; time?: unknown }) {
  const range =
    extractTimeRangeFromBookingDate(booking.date) ||
    (typeof booking.time === 'string' && booking.time.includes('-') ? booking.time : null);
  if (!range) return null;

  const slotParts = range.split(',').map((part) => part.trim()).filter(Boolean);
  const firstSlot = slotParts[0] ?? range;
  const lastSlot = slotParts[slotParts.length - 1] ?? range;

  const startMatch = firstSlot.match(/(\d{1,2}):(\d{2})\s*-/);
  const endMatch = lastSlot.match(/-\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!startMatch || !endMatch) return null;

  return {
    range,
    startHour: parseInt(startMatch[1], 10),
    startMin: parseInt(startMatch[2], 10),
    endHour: parseInt(endMatch[1], 10),
    endMin: parseInt(endMatch[2], 10),
    meridian: endMatch[3],
  };
}

function slotInstant(
  booking: { date?: unknown },
  hour24: number,
  minute: number
): Date | null {
  const dateField = typeof booking.date === 'string' ? booking.date : '';
  const dayPart = dateField.split(' | ')[0]?.trim() ?? '';
  const dayMatch = dayPart.match(/^(Dom|Lun|Mar|Mié|Mie|Jue|Vie|Sáb|Sab)\s+(\d{1,2})$/i);

  const now = new Date();
  let base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour24, minute, 0, 0);

  if (dayMatch) {
    const dayNum = parseInt(dayMatch[2], 10);
    base = resolveCalendarDay(dayNum, now);
    base.setHours(hour24, minute, 0, 0);
  }

  return base;
}

/**
 * Inicio del turno (usa la misma meridiana que el fin del rango, ej. 07:00 - 08:30 PM → 19:00).
 */
export function getBookingSlotStart(booking: {
  date?: unknown;
  time?: unknown;
}): Date | null {
  const parsed = parseSlotRange(booking);
  if (!parsed) return null;
  const hour24 = parseMeridianHour(parsed.startHour, parsed.meridian);
  return slotInstant(booking, hour24, parsed.startMin);
}

/**
 * Fin del turno reservado. Usa `date` ("Lun 14 | 07:00 - 08:30 PM") o `time` si trae el rango.
 */
export function getBookingSlotEnd(booking: {
  date?: unknown;
  time?: unknown;
}): Date | null {
  const parsed = parseSlotRange(booking);
  if (!parsed) return null;
  const hour24 = parseMeridianHour(parsed.endHour, parsed.meridian);
  return slotInstant(booking, hour24, parsed.endMin);
}

/** True si el usuario aún puede cancelar (upcoming y faltan al menos CANCEL_MIN_HOURS_BEFORE h). */
export function canCancelBooking(
  booking: { status?: string; date?: unknown; time?: unknown },
  now: Date = new Date()
): { allowed: boolean; reason?: string } {
  if (booking.status === 'pending') {
    return { allowed: true };
  }
  if (booking.status !== 'upcoming') {
    return { allowed: false, reason: 'Esta reserva ya no se puede cancelar desde la app.' };
  }

  const start = getBookingSlotStart(booking);
  if (!start) return { allowed: true };

  const msUntilStart = start.getTime() - now.getTime();
  const minMs = CANCEL_MIN_HOURS_BEFORE * 60 * 60 * 1000;

  if (msUntilStart < minMs) {
    return {
      allowed: false,
      reason: `Solo puedes cancelar hasta ${CANCEL_MIN_HOURS_BEFORE} horas antes del turno. Contacta a la cancha si necesitas ayuda.`,
    };
  }
  return { allowed: true };
}

export function isBookingSlotEnded(
  booking: { date?: unknown; time?: unknown },
  now: Date = new Date()
): boolean {
  const end = getBookingSlotEnd(booking);
  if (!end) return false;
  return now.getTime() > end.getTime();
}

/**
 * Pendiente cuyo turno ya empezó: el admin ya no debe aprobar/rechazar en la lista activa.
 */
export function isPendingApprovalExpired(
  booking: { status?: string; date?: unknown; time?: unknown },
  now: Date = new Date()
): boolean {
  if (booking.status !== 'pending') return false;
  const start = getBookingSlotStart(booking);
  if (start) return now.getTime() >= start.getTime();
  return isBookingSlotEnded(booking, now);
}

export function shouldAutoCompleteBooking(
  booking: { status?: string; date?: unknown; time?: unknown },
  now: Date = new Date()
): boolean {
  if (booking.status !== 'upcoming') return false;
  const end = getBookingSlotEnd(booking);
  if (!end) return false;
  const graceMs = AUTO_COMPLETE_GRACE_MINUTES * 60 * 1000;
  return now.getTime() > end.getTime() + graceMs;
}

function timestampToMs(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number') return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  if (typeof value === 'object') {
    const ts = value as { seconds?: number; toMillis?: () => number };
    if (typeof ts.toMillis === 'function') return ts.toMillis();
    if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  }
  return null;
}

/** Cuándo se creó la reserva en Firestore (para ordenar historial). */
export function getBookingCreatedAtMs(booking: {
  createdAt?: unknown;
  updatedAt?: unknown;
  date?: unknown;
  time?: unknown;
}): number {
  return (
    timestampToMs(booking.createdAt) ??
    timestampToMs(booking.updatedAt) ??
    getBookingSlotEnd(booking)?.getTime() ??
    0
  );
}

/** Más reciente primero (última reserva hecha arriba). */
export function compareBookingsNewestFirst(
  a: { createdAt?: unknown; updatedAt?: unknown; date?: unknown; time?: unknown },
  b: { createdAt?: unknown; updatedAt?: unknown; date?: unknown; time?: unknown }
): number {
  return getBookingCreatedAtMs(b) - getBookingCreatedAtMs(a);
}
