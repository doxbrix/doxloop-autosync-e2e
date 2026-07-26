import assert from "node:assert/strict";
import { createServer } from "node:http";
import test from "node:test";
import { createApp } from "../src/app.js";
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
    assert.equal((await listed.json()).tasks.length, 1);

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

test("filters tasks by status and priority", async () => {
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
  }, { store });
});
