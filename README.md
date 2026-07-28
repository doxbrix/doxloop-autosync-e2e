# QueuePilot API

QueuePilot is a dependency-free Node.js service for creating and managing
short-lived background-task records. It is intentionally small enough to audit
but rich enough to exercise Doxloop documentation synchronization.

## Run locally

```bash
npm start
```

The server listens on `http://127.0.0.1:8080` by default. Set
`QUEUEPILOT_API_KEY` to require the same value in the `x-api-key` header for
every `/v1/*` request.

## Configuration

| Variable | Default | Effect |
| --- | --- | --- |
| `PORT` | `8080` | TCP port bound on `127.0.0.1`. |
| `QUEUEPILOT_API_KEY` | unset | When set, every `/v1/*` request must send the same value in `x-api-key`. |
| `MAX_PENDING_TASKS` | `500` | Combined ceiling for `scheduled` and `pending` tasks. |
| `RATE_LIMIT_PER_MINUTE` | `150` | Requests allowed per caller per minute on `/v1/*`. |
| `TASK_RETENTION_MINUTES` | `60` | How long settled tasks are kept before pruning. |
| `QUEUEPILOT_LOG_LEVEL` | `info` | One of `debug`, `info`, `warn`, `error`. |

## Task lifecycle

A task is created as `pending`, or as `scheduled` when `runAfter` is in the
future. A scheduled task becomes `pending` once `POST /v1/tasks/:id/release` is
called at or after its `runAfter` time.

From `pending` a task can settle as `completed`, `failed`, or `canceled`.
Reporting a failure consumes one attempt: while attempts remain the task returns
to `pending`, and once `maxAttempts` is spent it settles as `failed`.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Version, uptime, and remaining queue capacity. |
| `GET` | `/v1/stats` | Task counts by status and remaining capacity. |
| `POST` | `/v1/tasks` | Create a task. |
| `GET` | `/v1/tasks` | List tasks, filtered by `status`, `priority`, and `limit`. |
| `GET` | `/v1/tasks/:id` | Read one task. |
| `POST` | `/v1/tasks/:id/release` | Promote a due scheduled task to `pending`. |
| `POST` | `/v1/tasks/:id/complete` | Settle a pending task as `completed`. |
| `POST` | `/v1/tasks/:id/fail` | Record a failed attempt, with an optional `reason`. |
| `POST` | `/v1/tasks/:id/retry` | Return a failed task to the queue. |
| `POST` | `/v1/tasks/:id/cancel` | Cancel a scheduled or pending task. |

Every `/v1/*` response carries `x-ratelimit-limit`, `x-ratelimit-remaining`, and
`x-ratelimit-reset`. A rate-limited response is `429 rate_limited` and includes
`retry-after`.

## Test

```bash
npm test
```
