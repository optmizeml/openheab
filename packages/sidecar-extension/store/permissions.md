# ExecutionOS Sidecar — Permissions Explanation

## Required Permissions

### `storage`
**Why**: Store device token and subject bindings locally. No cloud sync.

### `activeTab`
**Why**: Access current tab's DOM to compute tab context hash from safe landmarks. Only active tab, not background tabs.

### `scripting`
**Why**: Inject content script to read safe landmarks (role, aria-label, data-testid). No code execution on page.

### `tabs`
**Why**: Query active tab for pairing and binding. No tab manipulation beyond user-initiated actions.

### `sidePanel` (Chrome/Edge only)
**Why**: Open extension panel UI. Falls back to tab/popup on Firefox.

### `<all_urls>` (host_permissions)
**Why**: Extension must work on any website user visits. Content script runs only on active tab. No cross-site data collection.

## What We DO NOT Do

- **No password reading**: Hard stop on password fields.
- **No form submission**: Never submits forms automatically.
- **No cross-site requests**: All API calls go to ExecutionOS servers only.
- **No background tabs**: Only accesses active tab.
- **No clipboard access**: Never reads or writes clipboard.
- **No notifications**: No push notifications or alerts.
