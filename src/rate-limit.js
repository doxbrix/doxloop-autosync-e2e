import { ApiError } from "./errors.js";

const WINDOW_MS = 60 * 1000;

/**
 * A fixed-window counter keyed by API key, or by remote address when the
 * service runs without authentication. Every `/v1/*` request consumes one slot.
 */
export class RateLimiter {
  constructor({ limitPerMinute = 120, now = () => Date.now() } = {}) {
    this.limitPerMinute = limitPerMinute;
    this.now = now;
    this.windows = new Map();
  }

  check(key) {
    const timestamp = this.now();
    const windowStart = timestamp - (timestamp % WINDOW_MS);
    const current = this.windows.get(key);
    const window =
      current && current.startedAt === windowStart ? current : { startedAt: windowStart, used: 0 };

    if (window.used >= this.limitPerMinute) {
      const retryAfter = Math.ceil((windowStart + WINDOW_MS - timestamp) / 1000);
      throw new ApiError(
        429,
        "rate_limited",
        `More than ${this.limitPerMinute} requests were made in one minute`,
        { retryAfter },
      );
    }

    window.used += 1;
    this.windows.set(key, window);
    return {
      limit: this.limitPerMinute,
      remaining: this.limitPerMinute - window.used,
      resetsAt: new Date(windowStart + WINDOW_MS).toISOString(),
    };
  }
}
