import { ApiError, errorBody } from "./errors.js";
import { TaskStore } from "./task-store.js";
import { validateCreateTask, validateListTaskFilters } from "./validation.js";

export function createApp({ store = new TaskStore(), apiKey } = {}) {
  return async function handle(request, response) {
    try {
      const url = new URL(request.url, "http://queuepilot.local");
      if (url.pathname === "/health" && request.method === "GET") {
        return send(response, 200, { status: "ok" });
      }

      if (!url.pathname.startsWith("/v1/")) {
        throw new ApiError(404, "route_not_found", "Route not found");
      }
      if (apiKey && request.headers["x-api-key"] !== apiKey) {
        throw new ApiError(401, "unauthorized", "A valid x-api-key header is required");
      }

      if (url.pathname === "/v1/tasks" && request.method === "POST") {
        const task = store.create(validateCreateTask(await readJson(request)));
        return send(response, 201, { task });
      }
      if (url.pathname === "/v1/tasks" && request.method === "GET") {
        return send(response, 200, {
          tasks: store.list(validateListTaskFilters(url.searchParams)),
        });
      }

      const match = /^\/v1\/tasks\/([^/]+)(\/cancel)?$/.exec(url.pathname);
      if (match && request.method === "GET" && !match[2]) {
        return send(response, 200, { task: store.get(decodeURIComponent(match[1])) });
      }
      if (match && request.method === "POST" && match[2] === "/cancel") {
        return send(response, 200, { task: store.cancel(decodeURIComponent(match[1])) });
      }

      throw new ApiError(404, "route_not_found", "Route not found");
    } catch (error) {
      const apiError =
        error instanceof ApiError
          ? error
          : new ApiError(500, "internal_error", "An unexpected error occurred");
      return send(response, apiError.status, errorBody(apiError));
    }
  };
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must contain valid JSON");
  }
}

function send(response, status, body) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(`${JSON.stringify(body)}\n`);
}
