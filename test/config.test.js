import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.js";

test("loadConfig supplies documented defaults", () => {
  assert.deepEqual(loadConfig({}), {
    host: "127.0.0.1",
    port: 4100,
    apiKey: undefined,
    maxPendingTasks: 100,
  });
});

test("loadConfig rejects non-positive limits", () => {
  assert.throws(() => loadConfig({ MAX_PENDING_TASKS: "0" }), /positive integer/);
});
