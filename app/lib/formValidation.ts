/**
 * Validación y saneamiento de entradas de formularios (nombres, correo, contraseña, textos).
 * Cédula/teléfono VE: ver veIdentityInput.ts
 */

const NAME_CHARS = "a-zA-ZáéíóúÁÉÍÓÚüÜñÑ";
const NAME_PART_RE = new RegExp(
  `^[${NAME_CHARS}]+(?:['-][${NAME_CHARS}]+)*$`
);

export const NAME_PART_MIN = 2;
export const NAME_PART_MAX = 40;
export const FULL_NAME_MIN = 5;
export const FULL_NAME_MAX = 80;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;
export const EMAIL_MAX = 254;

/** Nombre o apellido (una palabra). Filtra números, puntos, símbolos raros al escribir. */
export function sanitizeNamePart(raw: string): string {
  const cleaned = raw.replace(new RegExp(`[^${NAME_CHARS}\\s'-]`, 'g'), '');
  return cleaned.replace(/\s+/g, ' ').replace(/^[\s'-]+/, '');
}

/** Nombre completo (varias palabras). */
export function sanitizeFullName(raw: string): string {
  const cleaned = raw.replace(new RegExp(`[^${NAME_CHARS}\\s'-]`, 'g'), '');
  return cleaned.replace(/\s+/g, ' ').replace(/^[\s'-]+|[\s'-]+$/g, '');
}

export function isValidNamePart(name: string): boolean {
  const t = name.trim();
  if (t.length < NAME_PART_MIN || t.length > NAME_PART_MAX) return false;
  return NAME_PART_RE.test(t);
}

export function getNamePartError(name: string, label = 'Este campo'): string | null {
  const t = name.trim();
  if (!t) return `${label} es obligatorio.`;
  if (t.length < NAME_PART_MIN) return `${label} debe tener al menos ${NAME_PART_MIN} letras.`;
  if (t.length > NAME_PART_MAX) return `${label} es demasiado largo.`;
  if (!NAME_PART_RE.test(t)) {
    return `${label} solo puede contener letras (sin números ni símbolos como puntos).`;
  }
  return null;
}

export function isValidFullName(name: string): boolean {
  const t = sanitizeFullName(name);
  const parts = t.split(' ').filter(Boolean);
  if (parts.length < 2) return false;
  if (t.length < FULL_NAME_MIN || t.length > FULL_NAME_MAX) return false;
  return parts.every((p) => isValidNamePart(p));
}

export function getFullNameError(name: string): string | null {
  const t = sanitizeFullName(name);
  if (!t) return 'El nombre completo es obligatorio.';
  const parts = t.split(' ').filter(Boolean);
  if (parts.length < 2) {
    return 'Escribe nombre y apellido (mínimo dos palabras).';
  }
  if (t.length < FULL_NAME_MIN) return 'El nombre completo es demasiado corto.';
  if (t.length > FULL_NAME_MAX) return 'El nombre completo es demasiado largo.';
  for (const part of parts) {
    const err = getNamePartError(part, 'Cada parte del nombre');
    if (err) return err;
  }
  return null;
}

/** Carrera, semestre u otros textos cortos sin símbolos raros. */
export function sanitizeShortText(raw: string, maxLen = 60): string {
  const cleaned = raw.replace(new RegExp(`[^${NAME_CHARS}0-9\\s.,()-]`, 'g'), '');
  return cleaned.replace(/\s+/g, ' ').slice(0, maxLen);
}

export function isValidSemestre(raw: string): boolean {
  const t = raw.trim();
  if (!t || t.length > 10) return false;
  if (/^\d{1,2}$/.test(t)) {
    const n = parseInt(t, 10);
    return n >= 1 && n <= 12;
  }
  return /^[IVXLC]{1,4}$/i.test(t);
}

export function getSemestreError(raw: string): string | null {
  if (!raw.trim()) return 'Indica el semestre o trimestre.';
  if (!isValidSemestre(raw)) return 'Semestre no válido (ej. 1–12 o I, II, III).';
  return null;
}

export function sanitizeEmail(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s/g, '');
}

/** Reglas al estilo RFC + dominio con TLD real (evita correos como "a@b" o "user@gmail"). */
export function isValidAuthEmail(email: string): boolean {
  const e = sanitizeEmail(email);
  if (!e || e.length > EMAIL_MAX) return false;

  const at = e.indexOf('@');
  if (at <= 0 || at !== e.lastIndexOf('@')) return false;

  const local = e.slice(0, at);
  const domain = e.slice(at + 1);

  if (local.length < 1 || local.length > 64) return false;
  if (!/^[a-z0-9._%+-]+$/.test(local)) return false;
  if (local.startsWith('.') || local.endsWith('.')) return false;
  if (local.includes('..')) return false;

  if (!domain || domain.length > 253) return false;
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) return false;
  if (!domain.includes('.')) return false;

  const labels = domain.split('.');
  if (labels.length < 2) return false;

  const tld = labels[labels.length - 1];
  if (tld.length < 2 || tld.length > 63) return false;
  if (!/^[a-z]+$/.test(tld)) return false;

  for (const label of labels) {
    if (!label || label.length > 63) return false;
    if (!/^[a-z0-9-]+$/i.test(label)) return false;
    if (label.startsWith('-') || label.endsWith('-')) return false;
  }

  return true;
}

export function getEmailError(email: string): string | null {
  const raw = email.trim();
  if (!raw) return 'Ingresa tu correo.';

  if (/\s/.test(raw)) return 'El correo no puede contener espacios.';

  const e = sanitizeEmail(raw);
  if (e.includes('..')) return 'El correo no puede tener puntos seguidos.';

  const at = e.indexOf('@');
  if (at <= 0) {
    if (!e.includes('@')) return 'Falta el @ y el dominio (ej. nombre@gmail.com).';
    return 'Escribe la parte antes del @ (tu nombre de usuario).';
  }

  const domain = e.slice(at + 1);
  if (!domain) return 'Falta el dominio después del @ (ej. @gmail.com).';
  if (!domain.includes('.')) {
    return 'El dominio debe incluir extensión (ej. @gmail.com, @hotmail.com).';
  }

  const tld = domain.split('.').pop() ?? '';
  if (tld.length < 2) {
    return 'La extensión del correo no es válida (ej. .com, .net, .ve).';
  }

  if (!isValidAuthEmail(e)) {
    return 'Correo no válido. Revisa la ortografía (ej. tu_nombre@gmail.com).';
  }

  return null;
}

export function sanitizePassword(raw: string): string {
  return raw.slice(0, PASSWORD_MAX);
}

export function isValidPassword(password: string): boolean {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return false;
  if (/^\s|\s$/.test(password)) return false;
  return true;
}

export function getPasswordError(password: string, confirm?: string): string | null {
  if (!password) return 'Ingresa una contraseña.';
  if (password.length < PASSWORD_MIN) return `Mínimo ${PASSWORD_MIN} caracteres.`;
  if (password.length > PASSWORD_MAX) return 'Contraseña demasiado larga.';
  if (/^\s|\s$/.test(password)) return 'La contraseña no puede empezar ni terminar con espacios.';
  if (confirm !== undefined && password !== confirm) return 'Las contraseñas no coinciden.';
  return null;
}
