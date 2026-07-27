import { ApiError } from "./errors.js";

const PRIORITIES = new Set(["low", "normal", "high", "urgent", "critical", "bulk"]);
const STATUSES = new Set(["scheduled", "pending", "completed", "failed", "canceled"]);
const MIN_TITLE_LENGTH = 3;
const MAX_TITLE_LENGTH = 200;
const MAX_ATTEMPTS_LIMIT = 10;
const MAX_SCHEDULE_DAYS = 30;
const MAX_LIST_LIMIT = 200;
const DEFAULT_LIST_LIMIT = 50;

export function validateCreateTask(input, now = new Date()) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError(400, "invalid_body", "Request body must be a JSON object");
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  if (title.length < MIN_TITLE_LENGTH || title.length > MAX_TITLE_LENGTH) {
    throw new ApiError(
      422,
      "invalid_task",
      "Task validation failed",
      { title: `must be between ${MIN_TITLE_LENGTH} and ${MAX_TITLE_LENGTH} characters` },
    );
  }

  const priority = input.priority ?? "normal";
  if (!PRIORITIES.has(priority)) {
    throw new ApiError(
      422,
      "invalid_task",
      "Task validation failed",
      { priority: "must be low, normal, high, urgent, critical, or bulk" },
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

  const maxAttempts = input.maxAttempts ?? 1;
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > MAX_ATTEMPTS_LIMIT) {
    throw new ApiError(
      422,
      "invalid_task",
      "Task validation failed",
      { maxAttempts: `must be an integer between 1 and ${MAX_ATTEMPTS_LIMIT}` },
    );
  }

  return { title, priority, payload, maxAttempts, runAfter: scheduleTime(input.runAfter, now) };
}

function scheduleTime(raw, now) {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") {
    throw new ApiError(422, "invalid_schedule", "Task schedule is not valid", {
      runAfter: "must be an ISO 8601 timestamp string",
    });
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(422, "invalid_schedule", "Task schedule is not valid", {
      runAfter: "must be an ISO 8601 timestamp string",
    });
  }
  const limit = now.getTime() + MAX_SCHEDULE_DAYS * 24 * 60 * 60 * 1000;
  if (parsed.getTime() > limit) {
    throw new ApiError(422, "invalid_schedule", "Task schedule is not valid", {
      runAfter: `must be no more than ${MAX_SCHEDULE_DAYS} days in the future`,
    });
  }
  return parsed.toISOString();
}

export function validateListTaskFilters(searchParams) {
  const status = searchParams.get("status");
  const priority = searchParams.get("priority");
  const rawLimit = searchParams.get("limit");

  if (status && !STATUSES.has(status)) {
    throw new ApiError(422, "invalid_filter", "Unsupported task status filter", {
      status: "must be scheduled, pending, completed, failed, or canceled",
    });
  }
  if (priority && !PRIORITIES.has(priority)) {
    throw new ApiError(422, "invalid_filter", "Unsupported task priority filter", {
      priority: "must be low, normal, high, urgent, critical, or bulk",
    });
  }

  let limit = DEFAULT_LIST_LIMIT;
  if (rawLimit !== null && rawLimit !== "") {
    limit = Number(rawLimit);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIST_LIMIT) {
      throw new ApiError(422, "invalid_filter", "Unsupported task list limit", {
        limit: `must be an integer between 1 and ${MAX_LIST_LIMIT}`,
      });
    }
  }

  return { status, priority, limit };
}

export function validateFailure(input) {
  if (input === undefined || input === null) return { reason: undefined };
  if (typeof input !== "object" || Array.isArray(input)) {
    throw new ApiError(400, "invalid_body", "Request body must be a JSON object");
  }
  const reason = input.reason;
  if (reason !== undefined && (typeof reason !== "string" || reason.trim().length === 0)) {
    throw new ApiError(422, "invalid_task", "Task validation failed", {
      reason: "must be a non-empty string when provided",
    });
  }
  return { reason: reason?.trim() };
}
