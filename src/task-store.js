import { randomUUID } from "node:crypto";
import { ApiError } from "./errors.js";

export class TaskStore {
  constructor({ maxPendingTasks = 125, now = () => new Date(), id = randomUUID } = {}) {
    this.maxPendingTasks = maxPendingTasks;
    this.now = now;
    this.id = id;
    this.tasks = new Map();
  }

  create(input) {
    const pending = [...this.tasks.values()].filter((task) => task.status === "pending");
    if (pending.length >= this.maxPendingTasks) {
      throw new ApiError(429, "queue_full", "The pending task limit has been reached");
    }

    const createdAt = this.now().toISOString();
    const task = {
      id: this.id(),
      title: input.title,
      priority: input.priority,
      payload: input.payload,
      status: "pending",
      createdAt,
      updatedAt: createdAt,
    };
    this.tasks.set(task.id, task);
    return structuredClone(task);
  }

  list({ status, priority } = {}) {
    return [...this.tasks.values()]
      .filter((task) => !status || task.status === status)
      .filter((task) => !priority || task.priority === priority)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((task) => structuredClone(task));
  }

  get(id) {
    const task = this.tasks.get(id);
    if (!task) throw new ApiError(404, "task_not_found", `Task ${id} was not found`);
    return structuredClone(task);
  }

  cancel(id) {
    const task = this.tasks.get(id);
    if (!task) throw new ApiError(404, "task_not_found", `Task ${id} was not found`);
    if (task.status !== "pending") {
      throw new ApiError(409, "task_not_pending", "Only pending tasks can be canceled");
    }
    task.status = "canceled";
    task.updatedAt = this.now().toISOString();
    return structuredClone(task);
  }
}
