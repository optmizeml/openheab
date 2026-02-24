# Streaming and SSE Budgets

## Overview

ExecuteOS targets "faster than ChatGPT" perceived speed: streaming everywhere, no dead air, single SSE per tab with heartbeat and reconnect.

## First paint

- **Target**: UI shows something within **150ms** (typing indicator or "Working on it" / "I'm on it").
- **Implementation**: `app/api/conversation/stream/route.ts` sends `{"type":"status","message":"I'm on it."}` immediately; budget check uses 150ms.
- **THINK**: Already streams content chunks.
- **PREPARE**: Streams plan progressively (status first, then plan steps).
- **EXECUTE**: Streams status + plan + execution_started; client connects to `/api/execution/stream` for live progress and proofs.

## SSE design

- **Single SSE connection per tab** for execution updates (e.g. `/api/execution/stream?goalId=...&runId=...`).
- **Heartbeat**: Server sends heartbeat every **20–30s** (e.g. 15–20s in code; doc target 20–30s) to keep connection alive and detect stalls.
- **Backoff + reconnect**: Client should implement exponential backoff and reconnect on disconnect.
- **STOP ALL**: Cancel in **<300ms**; UI reflects stop instantly. API: `POST /api/execution/global-kill`.

## Mode budgets

| Mode     | First visible | First token/step | Streaming start |
|----------|----------------|------------------|-----------------|
| THINK    | <150ms         | <400ms           | <300ms          |
| PREPARE  | <150ms         | <500ms           | <400ms          |
| EXECUTE  | <150ms         | <500ms           | <500ms          |

## Perf assertions in CI

Lightweight checks in `test:ci:core` validate budget constants and that streaming/SSE contracts are defined (no flaky timings in CI). See `tests/perf/streaming-budgets.test.ts`.
