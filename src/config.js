const DEFAULT_PORT = 8080;
const DEFAULT_MAX_PENDING_TASKS = 500;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 120;
const DEFAULT_TASK_RETENTION_MINUTES = 60;
const LOG_LEVELS = new Set(["debug", "info", "warn", "error"]);

export function loadConfig(env = process.env) {
  return {
    host: "127.0.0.1",
    port: positiveInteger(env.PORT, DEFAULT_PORT, "PORT"),
    apiKey: env.QUEUEPILOT_API_KEY?.trim() || undefined,
    maxPendingTasks: positiveInteger(
      env.MAX_PENDING_TASKS,
      DEFAULT_MAX_PENDING_TASKS,
      "MAX_PENDING_TASKS",
    ),
    rateLimitPerMinute: positiveInteger(
      env.RATE_LIMIT_PER_MINUTE,
      DEFAULT_RATE_LIMIT_PER_MINUTE,
      "RATE_LIMIT_PER_MINUTE",
    ),
    taskRetentionMinutes: positiveInteger(
      env.TASK_RETENTION_MINUTES,
      DEFAULT_TASK_RETENTION_MINUTES,
      "TASK_RETENTION_MINUTES",
    ),
    logLevel: logLevel(env.QUEUEPILOT_LOG_LEVEL),
  };
}

function positiveInteger(raw, fallback, name) {
  if (raw === undefined || raw === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new Error(`${name} must be a positive integer`);
  }
  return parsed;
}

function logLevel(raw) {
  if (raw === undefined || raw === "") return "info";
  const value = raw.trim().toLowerCase();
  if (!LOG_LEVELS.has(value)) {
    throw new Error("QUEUEPILOT_LOG_LEVEL must be debug, info, warn, or error");
  }
  return value;
}
