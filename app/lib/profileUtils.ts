/** Perfil listo para reservar (nombre, cédula y teléfono en Firestore). */
export function isProfileComplete(profile: Record<string, unknown> | null | undefined): boolean {
  if (!profile) return false;
  const name = typeof profile.name === 'string' ? profile.name.trim() : '';
  const cedula = typeof profile.cedula === 'string' ? profile.cedula.trim() : '';
  const phone = typeof profile.phone === 'string' ? profile.phone.trim() : '';
  return Boolean(name && cedula && phone);
}
