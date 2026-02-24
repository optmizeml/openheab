# ExecuteOS Local Operator Chrome Extension

## Installation (Development)

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the `extension` directory
5. Extension will be installed

## Pairing

1. Click the extension icon in Chrome toolbar
2. Get your User ID and Session ID from ExecuteOS (Settings > Extensions)
3. Enter both IDs in the popup
4. Click "Pair"
5. Status should change to "Connected"

## Usage

Once paired, ExecuteOS will automatically use the local operator for browser actions when:
- You're logged into websites in your browser
- Actions require your authenticated session
- Server-side browser operator is unavailable or slower

## Features

- ✅ Runs in your authenticated browser session
- ✅ No server-side browser overhead
- ✅ CAPTCHA/2FA detection and pause
- ✅ Proof bundles (screenshots, DOM snapshots)
- ✅ Idempotency (no duplicate actions)
- ✅ Risk controls (approvals for high-risk actions)

## Development

### File Structure

- `manifest.json` - Extension configuration
- `background.js` - Service worker (WebSocket communication)
- `content.js` - Content script (page context)
- `injected.js` - Injected script (page JavaScript context)
- `popup.html/js` - Extension popup UI

### Building

No build step required - extension runs directly from source.

### Testing

Run tests: `npm test -- tests/local-operator.test.ts`

## Icons

Place icon files in `extension/icons/`:
- `icon16.png` (16x16)
- `icon48.png` (48x48)
- `icon128.png` (128x128)

For now, you can use placeholder icons or create simple ones.
