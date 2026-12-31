/**
 * Fixed-window limiter held in memory. Each server instance counts separately,
 * so this slows abuse rather than enforcing an exact global quota.
 */
export class RateLimiter {
  private readonly windows = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns seconds to wait, or 0 if the request may proceed. */
  take(key: string, now = Date.now()): number {
    if (this.windows.size > 5_000)
      for (const [k, w] of this.windows) if (w.resetAt <= now) this.windows.delete(k);
    const current = this.windows.get(key);
    if (!current || current.resetAt <= now) {
      this.windows.set(key, { count: 1, resetAt: now + this.windowMs });
      return 0;
    }
    current.count += 1;
    return current.count > this.limit ? Math.ceil((current.resetAt - now) / 1000) : 0;
  }
}
