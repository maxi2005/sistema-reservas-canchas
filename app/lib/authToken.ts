import { reload, type User } from 'firebase/auth';

/**
 * Tras verificar el correo en el navegador, Firestore sigue leyendo el JWT antiguo
 * hasta forzar recarga del usuario + token (getIdToken(true)).
 */
export async function refreshAuthVerificationState(user: User): Promise<boolean> {
  await reload(user);
  await user.getIdToken(true);
  return !!user.emailVerified;
}

export function isPermissionDeniedError(error: unknown): boolean {
  const code = (error as { code?: string })?.code ?? '';
  const message = (error as { message?: string })?.message ?? '';
  return (
    code === 'permission-denied' ||
    /missing or insufficient permissions/i.test(message)
  );
}

export function permissionDeniedMessage(): string {
  return 'No se pudo guardar. Confirma que verificaste tu correo (abre el enlace del email) y pulsa Continuar en la pantalla de verificación antes de completar el perfil.';
}
