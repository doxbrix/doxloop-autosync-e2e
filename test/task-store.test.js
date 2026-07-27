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
  assert.equal(created.attempts, 0);
  assert.equal(created.maxAttempts, 1);
  assert.deepEqual(tasks.get("task-123"), created);
});

test("creates a scheduled task when runAfter is in the future", () => {
  const tasks = store();
  const created = tasks.create({
    title: "Send reminder",
    priority: "normal",
    payload: {},
    runAfter: "2026-07-26T18:00:00.000Z",
  });
  assert.equal(created.status, "scheduled");
  assert.throws(() => tasks.release("task-123"), (error) => error.code === "task_not_due");
});

test("cancels a pending task", () => {
  const tasks = store();
  tasks.create({ title: "Send report", priority: "normal", payload: {} });
  assert.equal(tasks.cancel("task-123").status, "canceled");
  assert.throws(
    () => tasks.cancel("task-123"),
    (error) => error.status === 409 && error.code === "task_not_cancelable",
  );
});

test("completes a pending task", () => {
  const tasks = store();
  tasks.create({ title: "Rebuild index", priority: "normal", payload: {} });
  const completed = tasks.complete("task-123");
  assert.equal(completed.status, "completed");
  assert.equal(completed.attempts, 1);
  assert.equal(completed.completedAt, "2026-07-26T12:00:00.000Z");
});

test("returns a task to the queue while attempts remain", () => {
  const tasks = store();
  tasks.create({ title: "Deliver report", priority: "normal", payload: {}, maxAttempts: 3 });

  const first = tasks.fail("task-123", { reason: "upstream timeout" });
  assert.equal(first.status, "pending");
  assert.equal(first.attempts, 1);
  assert.equal(first.failureReason, "upstream timeout");

  tasks.fail("task-123");
  const last = tasks.fail("task-123");
  assert.equal(last.status, "failed");
  assert.equal(last.attempts, 3);
});

test("refuses to retry a task that used every attempt", () => {
  const tasks = store();
  tasks.create({ title: "Deliver report", priority: "normal", payload: {}, maxAttempts: 1 });
  tasks.fail("task-123");
  assert.throws(() => tasks.retry("task-123"), (error) => error.code === "retry_exhausted");
});

test("enforces the pending task limit across scheduled and pending work", () => {
  const tasks = store({ maxPendingTasks: 1 });
  tasks.create({ title: "First task", priority: "normal", payload: {} });
  assert.throws(
    () => tasks.create({ title: "Second task", priority: "normal", payload: {} }),
    (error) => error.status === 429 && error.code === "queue_full",
  );
});

test("filters tasks by status, priority, and limit", () => {
  let nextId = 0;
  const tasks = store({ id: () => `task-${++nextId}` });
  tasks.create({ title: "Routine export", priority: "normal", payload: {} });
  const urgent = tasks.create({ title: "Restore production", priority: "urgent", payload: {} });
  tasks.cancel(urgent.id);

  assert.deepEqual(tasks.list({ priority: "urgent" }).tasks.map((task) => task.id), [urgent.id]);
  assert.deepEqual(tasks.list({ status: "pending" }).tasks.map((task) => task.id), ["task-1"]);

  const page = tasks.list({ limit: 1 });
  assert.equal(page.tasks.length, 1);
  assert.equal(page.total, 2);
  assert.equal(page.truncated, true);
});

test("prunes settled tasks once the retention window elapses", () => {
  let clock = new Date("2026-07-26T12:00:00.000Z");
  const tasks = new TaskStore({
    id: () => "task-old",
    taskRetentionMinutes: 30,
    now: () => clock,
  });
  tasks.create({ title: "Old work", priority: "normal", payload: {} });
  tasks.complete("task-old");

  assert.equal(tasks.prune(), 0);
  clock = new Date("2026-07-26T13:00:00.000Z");
  assert.equal(tasks.prune(), 1);
  assert.equal(tasks.stats().total, 0);
});

test("reports queue statistics", () => {
  let nextId = 0;
  const tasks = store({ id: () => `task-${++nextId}`, maxPendingTasks: 10 });
  tasks.create({ title: "Routine export", priority: "normal", payload: {} });
  tasks.create({ title: "Later work", priority: "low", payload: {}, runAfter: "2026-07-27T00:00:00.000Z" });

  const stats = tasks.stats();
  assert.equal(stats.counts.pending, 1);
  assert.equal(stats.counts.scheduled, 1);
  assert.equal(stats.remaining, 8);
});
