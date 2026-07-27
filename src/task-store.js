import { randomUUID } from "node:crypto";
import { ApiError } from "./errors.js";

const ACTIVE_STATUSES = new Set(["scheduled", "pending"]);
const TERMINAL_STATUSES = new Set(["completed", "failed", "canceled"]);

export class TaskStore {
  constructor({
    maxPendingTasks = 500,
    taskRetentionMinutes = 60,
    now = () => new Date(),
    id = randomUUID,
  } = {}) {
    this.maxPendingTasks = maxPendingTasks;
    this.taskRetentionMinutes = taskRetentionMinutes;
    this.now = now;
    this.id = id;
    this.tasks = new Map();
  }

  create(input) {
    const active = [...this.tasks.values()].filter((task) => ACTIVE_STATUSES.has(task.status));
    if (active.length >= this.maxPendingTasks) {
      throw new ApiError(429, "queue_full", "The pending task limit has been reached");
    }

    const createdAt = this.now().toISOString();
    const scheduled = input.runAfter !== undefined && input.runAfter > createdAt;
    const task = {
      id: this.id(),
      title: input.title,
      priority: input.priority,
      payload: input.payload,
      status: scheduled ? "scheduled" : "pending",
      attempts: 0,
      maxAttempts: input.maxAttempts ?? 1,
      runAfter: input.runAfter,
      failureReason: undefined,
      createdAt,
      updatedAt: createdAt,
      completedAt: undefined,
    };
    this.tasks.set(task.id, task);
    return structuredClone(task);
  }

  list({ status, priority, limit } = {}) {
    const matching = [...this.tasks.values()]
      .filter((task) => !status || task.status === status)
      .filter((task) => !priority || task.priority === priority)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    const page = limit === undefined ? matching : matching.slice(0, limit);
    return {
      tasks: page.map((task) => structuredClone(task)),
      total: matching.length,
      truncated: page.length < matching.length,
    };
  }

  get(id) {
    return structuredClone(this.require(id));
  }

  /** Promote a scheduled task once its `runAfter` time has passed. */
  release(id) {
    const task = this.require(id);
    if (task.status !== "scheduled") {
      throw new ApiError(409, "task_not_scheduled", "Only scheduled tasks can be released");
    }
    const now = this.now().toISOString();
    if (task.runAfter !== undefined && task.runAfter > now) {
      throw new ApiError(409, "task_not_due", `Task ${id} is not due until ${task.runAfter}`);
    }
    task.status = "pending";
    task.updatedAt = now;
    return structuredClone(task);
  }

  complete(id) {
    const task = this.require(id);
    if (task.status !== "pending") {
      throw new ApiError(409, "task_not_pending", "Only pending tasks can be completed");
    }
    const now = this.now().toISOString();
    task.status = "completed";
    task.attempts += 1;
    task.updatedAt = now;
    task.completedAt = now;
    return structuredClone(task);
  }

  /**
   * Record a failed attempt. The task returns to `pending` while attempts
   * remain, and settles as `failed` once the allowance is spent.
   */
  fail(id, { reason } = {}) {
    const task = this.require(id);
    if (task.status !== "pending") {
      throw new ApiError(409, "task_not_pending", "Only pending tasks can be failed");
    }
    const now = this.now().toISOString();
    task.attempts += 1;
    task.failureReason = reason;
    task.updatedAt = now;
    if (task.attempts >= task.maxAttempts) {
      task.status = "failed";
      task.completedAt = now;
    }
    return structuredClone(task);
  }

  /** Return a settled `failed` task to the queue with a fresh allowance. */
  retry(id) {
    const task = this.require(id);
    if (task.status !== "failed") {
      throw new ApiError(409, "task_not_failed", "Only failed tasks can be retried");
    }
    if (task.attempts >= task.maxAttempts) {
      throw new ApiError(
        409,
        "retry_exhausted",
        `Task ${id} has used all ${task.maxAttempts} allowed attempts`,
      );
    }
    const now = this.now().toISOString();
    task.status = "pending";
    task.failureReason = undefined;
    task.completedAt = undefined;
    task.updatedAt = now;
    return structuredClone(task);
  }

  cancel(id) {
    const task = this.require(id);
    if (!ACTIVE_STATUSES.has(task.status)) {
      throw new ApiError(
        409,
        "task_not_cancelable",
        "Only scheduled or pending tasks can be canceled",
      );
    }
    const now = this.now().toISOString();
    task.status = "canceled";
    task.updatedAt = now;
    task.completedAt = now;
    return structuredClone(task);
  }

  /** Drop settled tasks whose retention window has elapsed. */
  prune() {
    const cutoff = new Date(this.now().getTime() - this.taskRetentionMinutes * 60 * 1000);
    let removed = 0;
    for (const [id, task] of this.tasks) {
      if (!TERMINAL_STATUSES.has(task.status)) continue;
      if (task.completedAt === undefined) continue;
      if (new Date(task.completedAt) > cutoff) continue;
      this.tasks.delete(id);
      removed += 1;
    }
    return removed;
  }

  stats() {
    const counts = { scheduled: 0, pending: 0, completed: 0, failed: 0, canceled: 0 };
    for (const task of this.tasks.values()) counts[task.status] += 1;
    return {
      counts,
      total: this.tasks.size,
      capacity: this.maxPendingTasks,
      remaining: Math.max(0, this.maxPendingTasks - counts.scheduled - counts.pending),
    };
  }

  require(id) {
    const task = this.tasks.get(id);
    if (!task) throw new ApiError(404, "task_not_found", `Task ${id} was not found`);
    return task;
  }
}
