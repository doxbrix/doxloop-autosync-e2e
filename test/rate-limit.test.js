import assert from "node:assert/strict";
import test from "node:test";
import { RateLimiter } from "../src/rate-limit.js";

test("reports the remaining quota inside one window", () => {
  const limiter = new RateLimiter({ limitPerMinute: 3, now: () => 1_000 });
  assert.equal(limiter.check("caller").remaining, 2);
  assert.equal(limiter.check("caller").remaining, 1);
  assert.equal(limiter.check("caller").remaining, 0);
});

test("rejects a caller that exceeds the limit and reports retryAfter", () => {
  const limiter = new RateLimiter({ limitPerMinute: 1, now: () => 30_000 });
  limiter.check("caller");
  assert.throws(
    () => limiter.check("caller"),
    (error) => error.status === 429 && error.code === "rate_limited" && error.details.retryAfter === 30,
  );
});

test("counts each caller separately and resets on the next window", () => {
  let clock = 0;
  const limiter = new RateLimiter({ limitPerMinute: 1, now: () => clock });
  limiter.check("first");
  assert.doesNotThrow(() => limiter.check("second"));

  clock = 60_000;
  assert.doesNotThrow(() => limiter.check("first"));
});
