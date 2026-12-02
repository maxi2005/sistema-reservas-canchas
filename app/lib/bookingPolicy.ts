/** Días hacia adelante que se pueden elegir al reservar (modal / calendario). */
export const BOOKING_MAX_ADVANCE_DAYS = 7;

/** Anticipo para reservar canchas de pago (La Cantera, La Caimanera). Urbe = gratis, sin anticipo. */
export const BOOKING_DEPOSIT_PERCENT = 0.5;

/** Texto UI: cómo se paga el 50% restante del turno. */
export const BALANCE_PAYMENT_LABEL = 'Resto al llegar (en persona)';
export const BALANCE_PAYMENT_SHORT = 'Resto en persona al llegar';
export const BALANCE_PAYMENT_HINT =
  'El resto del turno se paga en persona cuando llegues a la cancha.';

export function isFreeCourt(courtName: string | null | undefined): boolean {
  if (!courtName) return false;
  return courtName.toLowerCase().includes('urbe');
}

export function isPaidCourt(courtName: string | null | undefined): boolean {
  return !isFreeCourt(courtName);
}

export function getDepositUsd(fullPriceUsd: number): number {
  const full = Number.isFinite(fullPriceUsd) && fullPriceUsd > 0 ? fullPriceUsd : 0;
  return Math.round(full * BOOKING_DEPOSIT_PERCENT * 100) / 100;
}

export function getBalanceUsd(fullPriceUsd: number): number {
  const full = Number.isFinite(fullPriceUsd) && fullPriceUsd > 0 ? fullPriceUsd : 0;
  return Math.round((full - getDepositUsd(full)) * 100) / 100;
}
