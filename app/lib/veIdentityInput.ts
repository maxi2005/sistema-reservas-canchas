/** Cédula venezolana: parte numérica 6–8 dígitos (SAIME). */
export const VE_CEDULA_DIGITS_MIN = 6;
export const VE_CEDULA_DIGITS_MAX = 8;

/** Móvil Venezuela: 10 dígitos locales sin +58 (ej. 4141234567). */
export const VE_PHONE_DIGITS_MIN = 10;
export const VE_PHONE_DIGITS_MAX = 10;

function digitsOnly(raw: string, maxLen: number): string {
  return raw.replace(/\D/g, '').slice(0, maxLen);
}

/** Solo dígitos de cédula (pantalla complete-profile). */
export function sanitizeCedulaDigits(raw: string): string {
  return digitsOnly(raw, VE_CEDULA_DIGITS_MAX);
}

/** Cédula completa V-12345678 / E-12345678. */
export function sanitizeCedulaFull(raw: string): string {
  const upper = raw.toUpperCase();
  const letterMatch = upper.match(/^([VE])(-)?(.*)$/);
  if (letterMatch) {
    const digits = digitsOnly(letterMatch[3], VE_CEDULA_DIGITS_MAX);
    return `${letterMatch[1]}-${digits}`;
  }
  const digits = digitsOnly(raw, VE_CEDULA_DIGITS_MAX);
  if (!digits) return '';
  return `V-${digits}`;
}

/** Dígitos locales del móvil (máx. 10), sin +58. */
export function sanitizeVePhoneDigits(raw: string): string {
  let d = digitsOnly(raw, 14);
  if (d.startsWith('58')) d = d.slice(2);
  if (d.startsWith('0') && d.length > VE_PHONE_DIGITS_MAX) {
    d = d.slice(1);
  }
  return d.slice(0, VE_PHONE_DIGITS_MAX);
}

export function vePhoneDigitsFromStored(stored: string): string {
  return sanitizeVePhoneDigits(stored.replace(/^\+58\s*/, ''));
}

export function formatVePhoneForStorage(digits: string): string {
  return `+58 ${sanitizeVePhoneDigits(digits)}`;
}

export function formatCedulaWithType(tipo: string, digits: string): string {
  return `${tipo.toUpperCase()}-${sanitizeCedulaDigits(digits)}`;
}

export function isValidCedulaDigits(digits: string): boolean {
  const len = digits.trim().length;
  return len >= VE_CEDULA_DIGITS_MIN && len <= VE_CEDULA_DIGITS_MAX;
}

export function isValidCedulaFull(cedula: string): boolean {
  const m = cedula.trim().toUpperCase().match(/^([VE])-(\d+)$/);
  if (!m) return false;
  return isValidCedulaDigits(m[2]);
}

export function isValidVePhoneDigits(digits: string): boolean {
  const d = sanitizeVePhoneDigits(digits);
  return d.length === VE_PHONE_DIGITS_MAX && /^4[0-9]{9}$/.test(d);
}

export const VE_CEDULA_DIGITS_HINT = `${VE_CEDULA_DIGITS_MIN} a ${VE_CEDULA_DIGITS_MAX} dígitos`;
export const VE_PHONE_DIGITS_HINT = `${VE_PHONE_DIGITS_MAX} dígitos (ej. 4141234567)`;
