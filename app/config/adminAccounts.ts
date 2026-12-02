/**
 * Cuentas de administrador (solo panel de reservas).
 * El campo `role: "admin"` en Firestore debe existir en `users/{uid}` para
 * aprobar/rechazar reservas (reglas de seguridad). Asígnalo en Firebase Console
 * si falta: Authentication → UID → Firestore users/{uid} → role: "admin"
 */
const ADMIN_EMAILS = new Set(['josemaximilianoadamm@gmail.com']);

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export function isAdminUser(
  user: { email?: string | null } | null | undefined,
  profile: { role?: string } | null | undefined
): boolean {
  if (profile?.role === 'admin') return true;
  return isAdminEmail(user?.email);
}
