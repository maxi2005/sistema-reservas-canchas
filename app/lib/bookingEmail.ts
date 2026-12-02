import { init, send } from '@emailjs/react-native';

let emailJsReady = false;

function getEmailJsConfig() {
  return {
    publicKey: process.env.EXPO_PUBLIC_EMAILJS_PUBLIC_KEY?.trim() || '',
    serviceId: process.env.EXPO_PUBLIC_EMAILJS_SERVICE_ID?.trim() || '',
    templateApproved: process.env.EXPO_PUBLIC_EMAILJS_TEMPLATE_APPROVED?.trim() || '',
    templateRejected: process.env.EXPO_PUBLIC_EMAILJS_TEMPLATE_REJECTED?.trim() || '',
  };
}

export function isBookingEmailConfigured(): boolean {
  const c = getEmailJsConfig();
  return Boolean(c.publicKey && c.serviceId && c.templateApproved && c.templateRejected);
}

function ensureEmailJsInit(): boolean {
  const { publicKey } = getEmailJsConfig();
  if (!publicKey) return false;
  if (!emailJsReady) {
    init({ publicKey });
    emailJsReady = true;
  }
  return true;
}

export type BookingEmailPayload = {
  toEmail: string;
  userName?: string;
  courtName: string;
  bookingDate: string;
  adminNote?: string;
};

export async function sendBookingApprovedEmail(payload: BookingEmailPayload): Promise<void> {
  const { serviceId, templateApproved } = getEmailJsConfig();
  if (!ensureEmailJsInit() || !templateApproved) return;
  if (!payload.toEmail?.trim()) return;

  await send(serviceId, templateApproved, {
    to_email: payload.toEmail.trim(),
    user_name: payload.userName?.trim() || 'Usuario',
    court_name: payload.courtName,
    booking_date: payload.bookingDate,
    status: 'aprobada',
    message:
      payload.adminNote?.trim() ||
      'Tu pago fue verificado. Tu reserva está confirmada. ¡Nos vemos en la cancha!',
  });
}

export async function sendBookingRejectedEmail(payload: BookingEmailPayload): Promise<void> {
  const { serviceId, templateRejected } = getEmailJsConfig();
  if (!ensureEmailJsInit() || !templateRejected) return;
  if (!payload.toEmail?.trim()) return;

  await send(serviceId, templateRejected, {
    to_email: payload.toEmail.trim(),
    user_name: payload.userName?.trim() || 'Usuario',
    court_name: payload.courtName,
    booking_date: payload.bookingDate,
    status: 'rechazada',
    message:
      payload.adminNote?.trim() ||
      'No pudimos validar tu comprobante. Revisa Mis reservas o contacta a la cancha.',
  });
}
