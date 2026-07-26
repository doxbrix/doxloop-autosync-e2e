import assert from "node:assert/strict";
import test from "node:test";
import { TaskStore } from "../src/task-store.js";

function store(options = {}) {
  return new TaskStore({
    now: () => new Date("2026-07-26T12:00:00.000Z"),
    id: () => "task-123",
    ...options,
  });
}

test("creates and retrieves a pending task", () => {
  const tasks = store();
  const created = tasks.create({ title: "Send report", priority: "high", payload: {} });
  assert.equal(created.id, "task-123");
  assert.equal(created.status, "pending");
  assert.deepEqual(tasks.get("task-123"), created);
});

test("cancels a pending task", () => {
  const tasks = store();
  tasks.create({ title: "Send report", priority: "normal", payload: {} });
  assert.equal(tasks.cancel("task-123").status, "canceled");
  assert.throws(() => tasks.cancel("task-123"), (error) => error.status === 409);
});

test("enforces the pending task limit", () => {
  const tasks = store({ maxPendingTasks: 1 });
  tasks.create({ title: "First task", priority: "normal", payload: {} });
  assert.throws(
    () => tasks.create({ title: "Second task", priority: "normal", payload: {} }),
    (error) => error.status === 429 && error.code === "queue_full",
  );
});

test("filters tasks by status and priority", () => {
  let nextId = 0;
  const tasks = store({ id: () => `task-${++nextId}` });
  tasks.create({ title: "Routine export", priority: "normal", payload: {} });
  const urgent = tasks.create({ title: "Restore production", priority: "urgent", payload: {} });
  tasks.cancel(urgent.id);

  assert.deepEqual(tasks.list({ priority: "urgent" }).map((task) => task.id), [urgent.id]);
  assert.deepEqual(tasks.list({ status: "pending" }).map((task) => task.id), ["task-1"]);
});
