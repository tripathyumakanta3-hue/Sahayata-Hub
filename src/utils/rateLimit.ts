export function isRateLimitError(status: number | undefined, message: string): boolean {
  if (status === 429) return true;
  return /429|resource_exhausted|quota\s+(exceeded|reached|temporarily)|rate\s*limit|too many requests/i.test(
    message
  );
}

export function extractRetryAfterSeconds(
  response: Response | null,
  data: { retryAfterSec?: unknown; retryAfter?: unknown } | null,
  fallbackSec = 15
): number {
  const bodyVal = Number(data?.retryAfterSec ?? data?.retryAfter);
  if (Number.isFinite(bodyVal) && bodyVal >= 1 && bodyVal <= 120) {
    return Math.ceil(bodyVal);
  }
  const headerVal = response?.headers.get('retry-after');
  if (headerVal) {
    const parsed = Number(headerVal.trim());
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
      return Math.ceil(parsed);
    }
  }
  return fallbackSec;
}

/**
 * Waits `totalSeconds` ticking once per second, aborting cleanly if `signal` fires
 * or if the caller invokes `skipWaitRef.current = true`.
 */
export async function waitWithCountdown(
  totalSeconds: number,
  onTick: (secondsLeft: number) => void,
  options?: {
    signal?: AbortSignal;
    skipRef?: { current: boolean };
  }
): Promise<void> {
  let remaining = Math.max(1, Math.ceil(totalSeconds));
  onTick(remaining);

  while (remaining > 0) {
    if (options?.signal?.aborted) {
      const abortErr = new Error('PDF ingestion was cancelled.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (options?.skipRef?.current) {
      options.skipRef.current = false;
      onTick(0);
      return;
    }
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(resolve, 1000);
      if (options?.signal) {
        const onAbort = () => {
          window.clearTimeout(timer);
          resolve();
        };
        options.signal.addEventListener('abort', onAbort, { once: true });
      }
    });
    remaining -= 1;
    onTick(Math.max(0, remaining));
  }
}
