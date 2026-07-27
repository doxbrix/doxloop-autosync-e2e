import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { API_VERSION, createApp } from "../src/app.js";
import { RateLimiter } from "../src/rate-limit.js";
import { TaskStore } from "../src/task-store.js";

async function withServer(callback, options = {}) {
  const server = createServer(createApp(options));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    await callback(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("creates, lists, reads, and cancels a task over HTTP", async () => {
  const store = new TaskStore({ id: () => "task-http" });
  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Generate invoice", priority: "high" }),
    });
    assert.equal(created.status, 201);
    assert.equal((await created.json()).task.id, "task-http");

    const listed = await fetch(`${baseUrl}/v1/tasks`);
    const page = await listed.json();
    assert.equal(page.tasks.length, 1);
    assert.equal(page.total, 1);
    assert.equal(page.truncated, false);

    const fetched = await fetch(`${baseUrl}/v1/tasks/task-http`);
    assert.equal((await fetched.json()).task.title, "Generate invoice");

    const canceled = await fetch(`${baseUrl}/v1/tasks/task-http/cancel`, { method: "POST" });
    assert.equal((await canceled.json()).task.status, "canceled");
  }, { store });
});

test("requires the configured API key", async () => {
  await withServer(async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/v1/tasks`);
    assert.equal(missing.status, 401);

    const allowed = await fetch(`${baseUrl}/v1/tasks`, {
      headers: { "x-api-key": "secret-for-test" },
    });
    assert.equal(allowed.status, 200);
  }, { apiKey: "secret-for-test" });
});

test("returns structured validation errors", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "x", priority: "impossible" }),
    });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).error.code, "invalid_task");
  });
});

test("filters tasks by status, priority, and limit", async () => {
  const store = new TaskStore({ id: () => "task-filtered" });
  store.create({ title: "Restore production", priority: "urgent", payload: {} });

  await withServer(async (baseUrl) => {
    const matching = await fetch(`${baseUrl}/v1/tasks?status=pending&priority=urgent`);
    assert.equal((await matching.json()).tasks.length, 1);

    const excluded = await fetch(`${baseUrl}/v1/tasks?priority=normal`);
    assert.equal((await excluded.json()).tasks.length, 0);

    const invalid = await fetch(`${baseUrl}/v1/tasks?status=finished`);
    assert.equal(invalid.status, 422);
    assert.equal((await invalid.json()).error.code, "invalid_filter");

    const badLimit = await fetch(`${baseUrl}/v1/tasks?limit=0`);
    assert.equal(badLimit.status, 422);
  }, { store });
});

test("reports service health with version and capacity", async () => {
  const store = new TaskStore({ maxPendingTasks: 10, id: () => "task-health" });
  store.create({ title: "Warm the cache", priority: "low", payload: {} });

  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/health`);
    const body = await response.json();
    assert.equal(body.status, "ok");
    assert.equal(body.version, API_VERSION);
    assert.equal(body.pendingTasks, 1);
    assert.equal(body.capacityRemaining, 9);
  }, { store });
});

test("completes a task and exposes queue statistics", async () => {
  const store = new TaskStore({ id: () => "task-done" });
  await withServer(async (baseUrl) => {
    await fetch(`${baseUrl}/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Rebuild the search index" }),
    });

    const completed = await fetch(`${baseUrl}/v1/tasks/task-done/complete`, { method: "POST" });
    const body = await completed.json();
    assert.equal(body.task.status, "completed");
    assert.equal(body.task.attempts, 1);

    const stats = await fetch(`${baseUrl}/v1/stats`);
    assert.equal((await stats.json()).counts.completed, 1);
  }, { store });
});

test("fails a task, settles it, and retries it", async () => {
  const store = new TaskStore({ id: () => "task-retry" });
  await withServer(async (baseUrl) => {
    await fetch(`${baseUrl}/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Deliver the nightly report", maxAttempts: 2 }),
    });

    const first = await fetch(`${baseUrl}/v1/tasks/task-retry/fail`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "upstream timeout" }),
    });
    const afterFirst = (await first.json()).task;
    assert.equal(afterFirst.status, "pending");
    assert.equal(afterFirst.attempts, 1);
    assert.equal(afterFirst.failureReason, "upstream timeout");

    const second = await fetch(`${baseUrl}/v1/tasks/task-retry/fail`, { method: "POST" });
    assert.equal((await second.json()).task.status, "failed");

    const retried = await fetch(`${baseUrl}/v1/tasks/task-retry/retry`, { method: "POST" });
    assert.equal(retried.status, 409);
    assert.equal((await retried.json()).error.code, "retry_exhausted");
  }, { store });
});

test("schedules a task and releases it when it is due", async () => {
  let clock = new Date("2026-01-01T00:00:00.000Z");
  const store = new TaskStore({ id: () => "task-later", now: () => clock });

  await withServer(async (baseUrl) => {
    const created = await fetch(`${baseUrl}/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Send the reminder email",
        runAfter: "2026-01-01T01:00:00.000Z",
      }),
    });
    assert.equal((await created.json()).task.status, "scheduled");

    const early = await fetch(`${baseUrl}/v1/tasks/task-later/release`, { method: "POST" });
    assert.equal(early.status, 409);
    assert.equal((await early.json()).error.code, "task_not_due");

    clock = new Date("2026-01-01T02:00:00.000Z");
    const released = await fetch(`${baseUrl}/v1/tasks/task-later/release`, { method: "POST" });
    assert.equal((await released.json()).task.status, "pending");
  }, { store, now: () => clock });
});

test("rejects a schedule that is too far in the future", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Archive last year", runAfter: "2099-01-01T00:00:00.000Z" }),
    });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).error.code, "invalid_schedule");
  });
});

test("rate limits requests and reports the remaining quota", async () => {
  const rateLimiter = new RateLimiter({ limitPerMinute: 2, now: () => 0 });
  await withServer(async (baseUrl) => {
    const first = await fetch(`${baseUrl}/v1/tasks`);
    assert.equal(first.headers.get("x-ratelimit-limit"), "2");
    assert.equal(first.headers.get("x-ratelimit-remaining"), "1");

    await fetch(`${baseUrl}/v1/tasks`);

    const limited = await fetch(`${baseUrl}/v1/tasks`);
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).error.code, "rate_limited");
    assert.equal(limited.headers.get("retry-after"), "60");
  }, { rateLimiter });
});
