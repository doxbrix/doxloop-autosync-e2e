import { ApiError, errorBody } from "./errors.js";
import { RateLimiter } from "./rate-limit.js";
import { TaskStore } from "./task-store.js";
import {
  validateCreateTask,
  validateFailure,
  validateListTaskFilters,
} from "./validation.js";

export const API_VERSION = "1.1.0";

const TASK_ACTIONS = new Set(["cancel", "complete", "fail", "retry", "release"]);

export function createApp({
  store = new TaskStore(),
  apiKey,
  rateLimiter = new RateLimiter(),
  startedAt = Date.now(),
  now = () => new Date(),
} = {}) {
  return async function handle(request, response) {
    try {
      const url = new URL(request.url, "http://queuepilot.local");

      if (url.pathname === "/health" && request.method === "GET") {
        const stats = store.stats();
        return send(response, 200, {
          status: "ok",
          version: API_VERSION,
          uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
          pendingTasks: stats.counts.pending,
          scheduledTasks: stats.counts.scheduled,
          capacityRemaining: stats.remaining,
        });
      }

      if (!url.pathname.startsWith("/v1/")) {
        throw new ApiError(404, "route_not_found", "Route not found");
      }
      if (apiKey && request.headers["x-api-key"] !== apiKey) {
        throw new ApiError(401, "unauthorized", "A valid x-api-key header is required");
      }

      const quota = rateLimiter.check(apiKey ?? request.socket?.remoteAddress ?? "anonymous");

      if (url.pathname === "/v1/stats" && request.method === "GET") {
        return send(response, 200, store.stats(), quota);
      }

      if (url.pathname === "/v1/tasks" && request.method === "POST") {
        const input = validateCreateTask(await readJson(request), now());
        return send(response, 201, { task: store.create(input) }, quota);
      }
      if (url.pathname === "/v1/tasks" && request.method === "GET") {
        const page = store.list(validateListTaskFilters(url.searchParams));
        return send(response, 200, page, quota);
      }

      const match = /^\/v1\/tasks\/([^/]+)(?:\/([a-z]+))?$/.exec(url.pathname);
      if (match) {
        const id = decodeURIComponent(match[1]);
        const action = match[2];

        if (request.method === "GET" && action === undefined) {
          return send(response, 200, { task: store.get(id) }, quota);
        }
        if (request.method === "POST" && action !== undefined && TASK_ACTIONS.has(action)) {
          return send(response, 200, { task: await runAction(store, request, id, action) }, quota);
        }
      }

      throw new ApiError(404, "route_not_found", "Route not found");
    } catch (error) {
      const apiError =
        error instanceof ApiError
          ? error
          : new ApiError(500, "internal_error", "An unexpected error occurred");
      const headers =
        apiError.code === "rate_limited" && apiError.details?.retryAfter !== undefined
          ? { "retry-after": String(apiError.details.retryAfter) }
          : undefined;
      return send(response, apiError.status, errorBody(apiError), undefined, headers);
    }
  };
}

async function runAction(store, request, id, action) {
  if (action === "cancel") return store.cancel(id);
  if (action === "complete") return store.complete(id);
  if (action === "release") return store.release(id);
  if (action === "retry") return store.retry(id);
  return store.fail(id, validateFailure(await readJson(request, { allowEmpty: true })));
}

async function readJson(request, { allowEmpty = false } = {}) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.trim() === "" && allowEmpty) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must contain valid JSON");
  }
}

function send(response, status, body, quota, extraHeaders) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    ...(quota
      ? {
          "x-ratelimit-limit": String(quota.limit),
          "x-ratelimit-remaining": String(quota.remaining),
          "x-ratelimit-reset": quota.resetsAt,
        }
      : {}),
    ...extraHeaders,
  });
  response.end(`${JSON.stringify(body)}\n`);
}
