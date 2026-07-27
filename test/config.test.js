import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.js";

test("loadConfig supplies documented defaults", () => {
  assert.deepEqual(loadConfig({}), {
    host: "127.0.0.1",
    port: 8080,
    apiKey: undefined,
    maxPendingTasks: 500,
    rateLimitPerMinute: 120,
    taskRetentionMinutes: 60,
    logLevel: "info",
  });
});

test("loadConfig rejects non-positive limits", () => {
  assert.throws(() => loadConfig({ MAX_PENDING_TASKS: "0" }), /positive integer/);
  assert.throws(() => loadConfig({ RATE_LIMIT_PER_MINUTE: "-5" }), /positive integer/);
  assert.throws(() => loadConfig({ TASK_RETENTION_MINUTES: "1.5" }), /positive integer/);
});

test("loadConfig validates the log level", () => {
  assert.equal(loadConfig({ QUEUEPILOT_LOG_LEVEL: "DEBUG" }).logLevel, "debug");
  assert.throws(() => loadConfig({ QUEUEPILOT_LOG_LEVEL: "chatty" }), /debug, info, warn, or error/);
});
