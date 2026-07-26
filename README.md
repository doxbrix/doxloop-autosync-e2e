# QueuePilot API

QueuePilot is a dependency-free Node.js service for creating and managing
short-lived background-task records. It is intentionally small enough to audit
but rich enough to exercise Doxloop documentation synchronization.

## Run locally

```bash
npm start
```

The server listens on `http://127.0.0.1:4100` by default. Set
`QUEUEPILOT_API_KEY` to require the same value in the `x-api-key` header for
every `/v1/*` request.

## Test

```bash
npm test
```
