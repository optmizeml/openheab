# Public Install Destination

## Overview

The Default Network Effect Layer (DNEL) provides a canonical public installation destination at `/public/install` that enables counterparties to adopt ExecutionOS in <60 seconds without writing code.

## Pages

### `/public/install`

Neutral, factual installation guide. No auth, no cookies, no tracking.

**Content:**
- 3-step installation instructions:
  1. Install sidecar extension (Chrome Web Store link)
  2. Open extension and click Pair (seamless pairing)
  3. Bind subject and run safe steps
- Deep-links:
  - Chrome Web Store link (configurable via `NEXT_PUBLIC_CHROME_STORE_LINK`)
  - Runtime node download link (configurable via `NEXT_PUBLIC_RUNTIME_NODE_LINK`)
- Public verification utility:
  - Input field for `execution_event_id` or `receipt_hash`
  - Links to `/verify/event/...` or `/public/receipt/...`

### `/public/install/chrome`, `/public/install/edge`, `/public/install/firefox`

Browser-specific install destination pages. Each shows:
- Step 1: Install extension (store link + direct zip fallback)
- Step 2: Pair (opens `/public/install?pair=1`)
- Step 3: Run safe steps

No marketing, no signup, no pricing. Factual instructions only.

### `/public/mobile`

Mobile Sidecar Console for when extension isn't possible. Requires authentication (SSR).

**Features:**
- Pair this device (same seamless pairing session flow)
- Choose subject (manual entry + recent subjects)
- Run next / Run all safe / Run skill
- Activity feed + undo (same 8s window)

**Mobile tab context:**
- Since DOM reading isn't reliable on mobile web, `tab_context_hash` = hostname + user-entered "context label" + optional "provider hint"
- Execution defaults to connectors plane when possible
- If no connector plane available → returns `manual_login_required` + guidance ("Use desktop/extension or connect a provider")

**Device type:** Mobile devices registered with `device_type = 'mobile_web'` in `sidecar_device_registrations`.

### `/public/runtime`

Runtime Node install page for desktop side-by-side execution.

**Content:**
- Step 1: Download runtime node (download link + Docker command)
- Step 2: Pair (opens `/public/install?pair=1` for seamless pairing)
- Step 3: Run safe steps

Runtime nodes register with `device_type = 'desktop_runtime'` and can execute via runtime_node plane.

### `/public/start`

Minimal redirect page that redirects to `/public/install`. Can be shared easily.

## First 60 Seconds Path

When a new organization pairs a sidecar device (via pairing_token path):

1. **Automatic first task creation:**
   - Creates an operational intent:
     - `subject_type: "onboarding"`
     - `subject_fingerprint: "first-device-{deviceId}"`
     - `desired_state: "ready"`
     - `is_proactive: true`
   - Writes feed event: "System is ready to execute safe steps. Choose a subject to begin."

2. **Extension panel shows:**
   - Subject picker
   - "Run next" / "Run all safe steps" buttons
   - Activity feed with undo

This ensures immediate payoff and makes the system feel ready to use.

## Non-Negotiables

- No auth required
- No cookies
- No tracking
- No marketing copy
- No pricing
- Factual, neutral language only
