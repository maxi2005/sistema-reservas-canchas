function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/** Errores típicos de red / servidor que suelen resolverse al reintentar. */
function looksTransientError(message?: string): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes('network') ||
    m.includes('unavailable') ||
    m.includes('deadline-exceeded') ||
    m.includes('deadline exceeded') ||
    m.includes('internal') ||
    m.includes('resource-exhausted') ||
    m.includes('aborted') ||
    m.includes('timeout') ||
    m.includes('failed to fetch') ||
    m.includes('connection')
  );
}

type ResultWithSuccess = { success: boolean; error?: string };

/**
 * Reintenta una operación que devuelve `{ success, error? }` solo si el fallo parece transitorio.
 */
export async function withRetryResult<T extends ResultWithSuccess>(
  fn: () => Promise<T>,
  options?: { attempts?: number; baseDelayMs?: number }
): Promise<T> {
  const attempts = Math.max(1, options?.attempts ?? 3);
  const baseDelayMs = options?.baseDelayMs ?? 350;
  let last: T | undefined;

  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(baseDelayMs * i);
    last = await fn();
    if (last.success) return last;
    if (!looksTransientError(last.error)) return last;
  }

  return last as T;
}
