import { createServer } from "node:http";
import { API_VERSION, createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { RateLimiter } from "./rate-limit.js";
import { TaskStore } from "./task-store.js";

const PRUNE_INTERVAL_MS = 60 * 1000;

const config = loadConfig();
const store = new TaskStore({
  maxPendingTasks: config.maxPendingTasks,
  taskRetentionMinutes: config.taskRetentionMinutes,
});
const rateLimiter = new RateLimiter({ limitPerMinute: config.rateLimitPerMinute });
const server = createServer(
  createApp({ store, apiKey: config.apiKey, rateLimiter }),
);

const prune = setInterval(() => {
  const removed = store.prune();
  if (removed > 0 && config.logLevel === "debug") {
    console.log(`Pruned ${removed} settled task(s)`);
  }
}, PRUNE_INTERVAL_MS);
prune.unref();

server.listen(config.port, config.host, () => {
  console.log(
    `QueuePilot ${API_VERSION} listening on http://${config.host}:${config.port} ` +
      `(capacity ${config.maxPendingTasks}, ${config.rateLimitPerMinute} req/min)`,
  );
});

function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  clearInterval(prune);
  server.close((error) => {
    process.exitCode = error ? 1 : 0;
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
