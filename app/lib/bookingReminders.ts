import { getBookingSlotStart, REMINDER_HOURS_BEFORE } from './bookingTime';
import {
  cancelLocalNotification,
  ensureNotificationPermission,
  getSchedulableDateTrigger,
  scheduleLocalNotification,
} from './notifications';

function reminderId(bookingId: string) {
  return `booking-reminder-${bookingId}`;
}

export { ensureNotificationPermission };

/**
 * Programa aviso local REMINDER_HOURS_BEFORE horas antes del turno (solo reservas confirmadas).
 * En Expo Go no hace nada (las notificaciones requieren APK).
 */
export async function scheduleBookingReminder(booking: {
  id: string;
  courtName?: string;
  date?: unknown;
  time?: unknown;
}): Promise<void> {
  if (!booking.id) return;

  const start = getBookingSlotStart(booking);
  if (!start) return;

  const triggerAt = new Date(start.getTime() - REMINDER_HOURS_BEFORE * 60 * 60 * 1000);
  if (triggerAt.getTime() <= Date.now() + 60_000) return;

  const granted = await ensureNotificationPermission();
  if (!granted) return;

  const court = booking.courtName || 'tu cancha';
  const dateLabel = typeof booking.date === 'string' ? booking.date.split(' | ')[0] : '';

  const trigger = await getSchedulableDateTrigger(triggerAt);
  if (!trigger) return;

  await scheduleLocalNotification({
    identifier: reminderId(booking.id),
    title: 'Recordatorio SportBook',
    body: `En ${REMINDER_HOURS_BEFORE} h juegas en ${court}${dateLabel ? ` (${dateLabel})` : ''}. ¡No faltes!`,
    data: { bookingId: booking.id },
    trigger,
  });
}

export async function cancelBookingReminder(bookingId: string): Promise<void> {
  if (!bookingId) return;
  await cancelLocalNotification(reminderId(bookingId));
}
