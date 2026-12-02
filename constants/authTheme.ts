/** Paleta compartida para flujos de autenticación (login / registro). */
export const AUTH = {
  bg: '#000000',
  card: '#1C1C1E',
  inputBg: '#2C2C2E',
  accent: '#00E676',
  white: '#FFFFFF',
  sub: '#8E8E93',
  icon: '#8E8E93',
  error: '#FF453A',
  borderSubtle: '#3A3A3C',
} as const;

export { isValidAuthEmail as isValidEmail } from '../app/lib/formValidation';
