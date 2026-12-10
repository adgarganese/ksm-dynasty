const SLEEPER_BASE = "https://api.sleeper.app/v1";

const DEFAULT_RETRIES = 3;
const BASE_DELAY_MS = 400;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class SleeperApiError extends Error {
  status: number;
  path: string;

  constructor(status: number, path: string, message?: string) {
    super(message ?? `Sleeper API error (${status}) for ${path}`);
    this.name = "SleeperApiError";
    this.status = status;
    this.path = path;
  }
}

/**
 * Read-only Sleeper fetch with retries/backoff.
 * Stay well under 1,000 calls/min (brief §6).
 */
export async function sleeperFetch<T>(
  path: string,
  options?: { retries?: number; allow404?: boolean },
): Promise<T | null> {
  const retries = options?.retries ?? DEFAULT_RETRIES;
  const allow404 = options?.allow404 ?? true;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(`${SLEEPER_BASE}${path}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });

      if (response.status === 404 && allow404) return null;

      if (response.status === 429 || response.status >= 500) {
        if (attempt < retries) {
          await sleep(BASE_DELAY_MS * 2 ** attempt);
          continue;
        }
        throw new SleeperApiError(response.status, path);
      }

      if (!response.ok) {
        throw new SleeperApiError(response.status, path);
      }

      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (error instanceof SleeperApiError && error.status < 500) {
        throw error;
      }
      if (attempt < retries) {
        await sleep(BASE_DELAY_MS * 2 ** attempt);
        continue;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`Sleeper request failed for ${path}`);
}

export { SLEEPER_BASE };
