/** Intervalo de actualización de la tasa BCV (ms). */
export const BCV_POLL_INTERVAL_MS = 45_000;

/** Solo si fallan todas las APIs y no hay EXPO_PUBLIC_BCV_RATE. */
export const FALLBACK_BCV_RATE = 535.39;

const FETCH_TIMEOUT_MS = 12_000;

export type BcvRateSource = 'dolarapi' | 'pydolarve' | 'env' | 'fallback';

export function parseRateValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/\./g, '').replace(',', '.');
    const n = parseFloat(cleaned.length < raw.trim().length ? raw.trim().replace(',', '.') : cleaned);
    if (Number.isFinite(n) && n > 0) return n;
    const n2 = parseFloat(raw.trim().replace(',', '.'));
    if (Number.isFinite(n2) && n2 > 0) return n2;
  }
  return null;
}

function rateFromEnv(): number | null {
  const raw = process.env.EXPO_PUBLIC_BCV_RATE?.trim();
  if (!raw) return null;
  return parseRateValue(raw);
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/** https://ve.dolarapi.com — tasa oficial BCV actualizada diariamente. */
async function fetchFromDolarApi(): Promise<number | null> {
  const data = await fetchJson<{ promedio?: unknown }>(
    'https://ve.dolarapi.com/v1/dolares/oficial'
  );
  return parseRateValue(data?.promedio);
}

/** https://pydolarve.org — respaldo. */
async function fetchFromPyDolarVe(): Promise<number | null> {
  const data = await fetchJson<{
    monitors?: { usd?: { price?: unknown; bid?: unknown }; bcv?: { price?: unknown } };
    price?: unknown;
  }>('https://pydolarve.org/api/v1/dollar?page=bcv');
  if (!data) return null;

  const candidates = [
    data.monitors?.usd?.price,
    data.monitors?.bcv?.price,
    data.monitors?.usd?.bid,
    data.price,
  ];

  for (const c of candidates) {
    const parsed = parseRateValue(c);
    if (parsed) return parsed;
  }
  return null;
}

/**
 * Obtiene la tasa BCV en vivo. Prioridad: APIs públicas → .env (solo respaldo) → constante.
 * No uses EXPO_PUBLIC_BCV_RATE salvo para pruebas sin internet.
 */
export async function fetchBcvRate(): Promise<{
  rate: number;
  fromApi: boolean;
  source: BcvRateSource;
}> {
  const liveSources: { source: BcvRateSource; fetch: () => Promise<number | null> }[] = [
    { source: 'dolarapi', fetch: fetchFromDolarApi },
    { source: 'pydolarve', fetch: fetchFromPyDolarVe },
  ];

  for (const { source, fetch } of liveSources) {
    const rate = await fetch();
    if (rate) return { rate, fromApi: true, source };
  }

  const envRate = rateFromEnv();
  if (envRate) return { rate: envRate, fromApi: false, source: 'env' };

  return { rate: FALLBACK_BCV_RATE, fromApi: false, source: 'fallback' };
}

/** Convierte precio en USD desde Firestore (puede venir undefined en reservas antiguas). */
export function normalizeUsdPrice(raw: unknown): number {
  if (raw == null || raw === '') return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const n = parseFloat(raw.trim().replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

export function usdToBs(usd: unknown, rate: unknown): number {
  const usdN = normalizeUsdPrice(usd);
  const rateN = typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : FALLBACK_BCV_RATE;
  return usdN * rateN;
}

export function formatBs(amount: unknown): string {
  const n = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return `Bs. ${n.toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatUsd(usd: unknown): string {
  return `$${normalizeUsdPrice(usd).toFixed(2)}`;
}

/** Etiqueta clara para la tasa (1 dólar en bolívares). */
export function formatBcvRateLabel(rate: unknown): string {
  const r = typeof rate === 'number' && Number.isFinite(rate) && rate > 0 ? rate : FALLBACK_BCV_RATE;
  return `1 USD = ${formatBs(r)}`;
}

export function formatPriceDual(usd: unknown, rate: unknown): string {
  const price = normalizeUsdPrice(usd);
  if (price === 0) return 'GRATIS';
  return `${formatUsd(price)} · ${formatBs(usdToBs(price, rate))}`;
}

export function bcvSourceLabel(source: BcvRateSource | undefined, usingFallback: boolean): string {
  if (source === 'dolarapi' || source === 'pydolarve') return 'En vivo';
  if (source === 'env') return 'Manual (.env)';
  if (usingFallback || source === 'fallback') return 'Sin conexión · referencia';
  return 'En vivo';
}
