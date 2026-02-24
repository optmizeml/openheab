# Always-On Desktop (Future)

OpenHeab runs as an always-on execution layer from **Chrome**, **Cloud** (cron/workers), and (optionally) **mobile** deep links. This doc describes how to add a **macOS menubar agent** later without changing core architecture.

## Current planes

- **Browser plane**: Extension + pairing + tab context (optional accelerator).
- **Runtime plane**: Dev workspace recipes; hard allowlist.
- **Cloud plane**: Cron routes (`/api/cron/operator-loop`, `/api/cron/routine-loop`, `/api/cron/template-quality`, `/api/cron/pack-trending`), queue workers, autopilot suggestions.

Execution is **not** tied to the browser: cron and in-app approvals keep the system “always running” even without Chrome.

## Adding a desktop menubar agent

1. **Pairing**: Reuse existing device pairing and `verifyDeviceToken`. The menubar app would register as a “device” and receive a device token; same flow as extension/runtime.
2. **API**: All execution goes through `routeExecutionPlan()`; the menubar app would call the same internal APIs (e.g. `/api/sidecar/execute` or a dedicated `/api/desktop/execute`) with the device token.
3. **No core changes**: Plan engine, Guardian, budgets, scopes, and execution boundaries stay unchanged. The desktop client is another authenticated client like the extension.
4. **Implementation**: A small Electron or Tauri menubar app that:
   - Opens a pairing URL (e.g. `NEXT_PUBLIC_APP_URL/pairing?source=desktop`)
   - Stores the device token securely (keychain)
   - Polls or receives push for “next action” and displays one-tap approve/skip
   - Calls execute API with the token when user approves

This document is a stub; when building the desktop agent, use the same contract as the sidecar/extension (device token, operational state, no new execution paths).
