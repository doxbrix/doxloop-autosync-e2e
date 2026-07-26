import { createServer } from "node:http";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { TaskStore } from "./task-store.js";

const config = loadConfig();
const store = new TaskStore({ maxPendingTasks: config.maxPendingTasks });
const server = createServer(createApp({ store, apiKey: config.apiKey }));

server.listen(config.port, config.host, () => {
  console.log(`QueuePilot listening on http://${config.host}:${config.port}`);
});

function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  server.close((error) => {
    process.exitCode = error ? 1 : 0;
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));
