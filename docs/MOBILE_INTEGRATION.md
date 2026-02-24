# Mobile & Desktop Integration

Honest capabilities and limitations. We do **not** claim "full phone takeover."

## Supported surfaces

### iOS
- **Shortcuts**: Exportable shortcut actions (e.g. "Run my daily plan", "Check needs-you") that open the app or deep link.
- **Push notifications**: For `NEEDS_YOU` and `approval_required` events. User can tap to open the correct task/settings.

### Android
- **Intent deep links**: Routes like `https://app.example.com/app?goalId=...&runId=...` open the app to the right thread.
- **Notifications**: Same as iOS for needs_you and approvals.

### Desktop
- **Chrome extension**: Pairing and browser automation (already implied). Extension can show needs-you and approval CTAs.
- **Playwright runner**: Optional server-side automation where policy allows (e.g. internal tools).

## Notification events

The execution engine emits:
- `user_input_requested` — reason: clarify, pair_browser, captcha, two_factor, confirm_payment, human_takeover, etc. Includes `goalId`, `runId`, `instructions`, `nextStep`.
- `execution_paused` — when approval required or plan mismatch. Includes `goalId`, `runId`, `message`, `reason`, `nextStep`.

Push subscriptions (e.g. `/api/notifications/push`) can send these to devices. Payload should include:
- `tag`: `needs_you` | `approval_required`
- `data`: `{ goalId, runId, deepLink }`
- `actions`: [{ action: 'open', title: 'Open' }]

## Deep link routes

- **App home**: `/{basePath}/app`
- **Goal/run**: `/{basePath}/app?goalId=...` or `/{basePath}/goals/{id}`
- **Settings (browser pair)**: `/{basePath}/settings` (then Connectors → Browser)

## Limitations

- No direct device control (no "tap on screen" or "read SMS" outside of provided integrations).
- No background execution on mobile beyond scheduled triggers that open the app or API.
- Browser automation requires paired browser (desktop or extension); not in-app WebView control.
