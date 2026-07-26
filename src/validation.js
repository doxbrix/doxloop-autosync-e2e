import { ApiError } from "./errors.js";

const PRIORITIES = new Set(["normal", "high"]);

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
      { priority: "must be normal or high" },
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
