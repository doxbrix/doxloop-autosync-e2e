import { ApiError } from "./errors.js";

const PRIORITIES = new Set(["normal", "high", "urgent", "critical", "bulk"]);
const STATUSES = new Set(["pending", "canceled"]);

export function validateCreateTask(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError(400, "invalid_body", "Request body must be a JSON object");
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title.length < 3 || title.length > 120) {
    throw new ApiError(
      422,
      "invalid_task",
      "Task validation failed",
      { title: "must be between 3 and 120 characters" },
    );
  }

  const priority = input.priority ?? "normal";
  if (!PRIORITIES.has(priority)) {
    throw new ApiError(
      422,
      "invalid_task",
      "Task validation failed",
      { priority: "must be normal, high, urgent, critical, or bulk" },
    );
  }

  const payload = input.payload ?? {};
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ApiError(
      422,
      "invalid_task",
      "Task validation failed",
      { payload: "must be a JSON object" },
    );
  }

  return { title, priority, payload };
}

export function validateListTaskFilters(searchParams) {
  const status = searchParams.get("status");
  const priority = searchParams.get("priority");

  if (status && !STATUSES.has(status)) {
    throw new ApiError(422, "invalid_filter", "Unsupported task status filter", {
      status: "must be pending or canceled",
    });
  }
  if (priority && !PRIORITIES.has(priority)) {
    throw new ApiError(422, "invalid_filter", "Unsupported task priority filter", {
      priority: "must be normal, high, urgent, critical, or bulk",
    });
  }

  return { status, priority };
}
