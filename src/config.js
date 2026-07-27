const DEFAULT_PORT = 4100;
const DEFAULT_MAX_PENDING_TASKS = 125;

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
