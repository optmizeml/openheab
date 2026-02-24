# OpenHeab Assist — Desktop Companion

Watch-only by default. Pairs with OpenHeab via a pairing code; sends minimal context digests (no raw screenshots).

## Build (Mac)

```bash
cd packages/openheab-assist
npm install
npm run build
```

Output: `dist/OpenHeab Assist-*.dmg` or `dist/OpenHeab Assist-*.zip`.

## Run (dev)

```bash
ASSIST_BASE_URL=http://localhost:3000 npm start
```

## Pairing

1. Open OpenHeab in the browser → Assist → Create pairing code.
2. Enter the code in this app when prompted.
3. The app stores the device credential locally (keychain on Mac when implemented).

## Safety

- Default: watch-only (suggestions only).
- "Allow actions" must be enabled in the web Assist page per device.
- No raw screenshots sent to the server; only allowlisted digest fields (e.g. `active_app`, `domain_category`).
- Set `ASSIST_GLOBAL_KILL_SWITCH=true` to disable Assist globally.

## Env

- `ASSIST_BASE_URL` — OpenHeab app URL (default from `APP_URL` or app.executeos.com).
- `ASSIST_GLOBAL_KILL_SWITCH` — Server-side; when true, all Assist endpoints return 503.
