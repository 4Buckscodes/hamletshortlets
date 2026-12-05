/**
 * Small protections for public endpoints that spend the provider's API allowance.
 *
 *  - TtlCache keeps recent answers so repeat searches never reach the provider.
 *  - coalesce makes simultaneous identical searches share one provider call.
 *  - createRateLimiter caps how often one visitor can ask.
 *
 * State lives in the function instance's memory, so this is best-effort: it stops one visitor or
 * a burst from draining the allowance, but it is not a global limit across every instance.
 * This file is copied into each function that uses it; a test keeps the copies identical.
 */

export class TtlCache<T> {
  private readonly entries = new Map<string, { value: T; expires: number }>();

  constructor(private readonly ttlMs: number, private readonly maxEntries = 200) {}

  get(key: string, now = Date.now()): T | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (hit.expires <= now) {
      this.entries.delete(key);
      return undefined;
    }
    return hit.value;
  }

  /** Returns the value even if it has expired, for use when the provider is failing. */
  getStale(key: string): T | undefined {
    return this.entries.get(key)?.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    if (this.entries.size >= this.maxEntries && !this.entries.has(key)) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { value, expires: now + this.ttlMs });
  }
}

export function createRateLimiter(options: { limit: number; windowMs: number; maxKeys?: number }) {
  const windows = new Map<string, { count: number; resetAt: number }>();
  const maxKeys = options.maxKeys ?? 5000;

  return function check(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const current = windows.get(key);
    if (!current || current.resetAt <= now) {
      if (windows.size >= maxKeys) {
        for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
        if (windows.size >= maxKeys) windows.clear();
      }
      windows.set(key, { count: 1, resetAt: now + options.windowMs });
      return { allowed: true, retryAfterSeconds: 0 };
    }
    current.count += 1;
    if (current.count > options.limit) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  };
}

export async function coalesce<T>(
  inflight: Map<string, Promise<T>>,
  key: string,
  work: () => Promise<T>,
): Promise<T> {
  const running = inflight.get(key);
  if (running) return running;
  const promise = work().finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

/** Best available visitor address behind the platform proxy. */
export function clientKey(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return req.headers.get('cf-connecting-ip')?.trim() || forwarded || 'unknown';
}

/**
 * Removes invisible characters (zero-width spaces and joiners, direction marks, soft hyphens,
 * byte-order marks, variation selectors and Unicode tag characters) from provider text.
 * Provider feeds can carry hidden characters; they must not reach our database, admin screens
 * or AI assistant, where they could hide text or make identical titles look different.
 */
export function stripInvisible(value: string): string {
  let out = '';
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    const hidden =
      code === 0x00ad ||
      (code >= 0x200b && code <= 0x200f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2060 && code <= 0x2064) ||
      (code >= 0x2066 && code <= 0x206f) ||
      code === 0xfeff ||
      (code >= 0xfe00 && code <= 0xfe0e) ||
      (code >= 0xe0000 && code <= 0xe007f) ||
      (code >= 0xe0100 && code <= 0xe01ef);
    if (!hidden) out += char;
  }
  return out;
}
