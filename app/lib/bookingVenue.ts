/** Deportes disponibles en La Cantera Soccer (fútbol y pádel). */
export const SPORT_OPTIONS = ['Fútbol', 'Pádel'] as const;
export type SportType = (typeof SPORT_OPTIONS)[number];

export function isMultiSportVenue(courtName: string | null | undefined): boolean {
  if (!courtName) return false;
  return courtName.toLowerCase().includes('cantera');
}

export function normalizeSportType(value: unknown): 'futbol' | 'padel' | '' {
  if (value == null) return '';
  const s = String(value)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (s.includes('padel')) return 'padel';
  if (s.includes('futbol')) return 'futbol';
  return '';
}

export function sameSportType(a: unknown, b: unknown): boolean {
  const left = normalizeSportType(a);
  const right = normalizeSportType(b);
  if (!left || !right) return false;
  return left === right;
}

/** Reservas antiguas sin deporte bloquean ambos; mismas deporte bloquean ese deporte. */
export function bookingBlocksSport(bookingSport: unknown, requestedSport: string): boolean {
  const normalizedBooking = normalizeSportType(bookingSport);
  if (!normalizedBooking) return true;
  return sameSportType(bookingSport, requestedSport);
}
