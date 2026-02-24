# OpenHeab rebrand — Phase 0 file list

## User-facing UI (pages/components) — MUST update

| File | What to change |
|------|----------------|
| `app/story/[id]/page.tsx` | "Handled by ExecutionOS" → "Handled by OpenHeab" |
| `components/public/LandingFAQ.tsx` | "ExecutionOS detects", "ExecutionOS asks" → OpenHeab |
| `components/v13/proof-share-bar.tsx` | Display openheab://ref (parseReference for input) |
| `components/operator/ProofShareModal.tsx` | openheab://ref default copy, "Verified by OpenHeab", "This does not share your accounts." |
| `components/executeos/chat-interface.tsx` | Share title "ExecuteOS proof" → "OpenHeab proof" |
| `components/oom/owned-outcomes.tsx` | "ExecutionOS protocol integrity..." → "OpenHeab protocol integrity..." or calm equivalent |
| `app/verify/event/[executionEventId]/page.tsx` | "With ExecutionOS" / "Without ExecutionOS" → "With OpenHeab" / "Without OpenHeab"; display openheab://ref |
| `app/public/why-executionos/page.tsx` | Full rebrand to OpenHeab (title, copy) or redirect to /landing |
| `app/pricing/page.tsx` | "ExecuteOS" → "OpenHeab" |
| `components/public/LandingProof.tsx` | Reference block use openheab://ref |
| `components/public/LandingSafety.tsx` | "ExecutionOS" heading → "OpenHeab" |
| `components/public/LandingHowItWorks.tsx` | "ExecutionOS actually handles" → "OpenHeab handles" |
| `components/executeos/referral-dashboard.tsx` | "Share ExecuteOS" → "Share OpenHeab" |
| `app/demo/page.tsx` | "Try ExecutionOS" → "Try OpenHeab" |
| `public/embed.js` | "Verified by ExecutionOS" / "Powered by ExecutionOS" → OpenHeab |
| `components/operator/aha-outcome-banner.tsx` | ref display openheab:// (parseReference) |
| `components/operator/share-modal.tsx` | ref display openheab:// |
| `components/public/PublicVerificationCopyRef.tsx` | ref display openheab:// |
| `components/connectors/execution-queue-panel.tsx` | executionos://resume is protocol — leave; UI label "Pending" already |

## Developer / protocol / internal — LEAVE AS-IS (unless rendered in UI)

- All `X-ExecutionOS-*` headers in API routes
- API/lib comments (ExecutionOS V5, etc.)
- `lib/v10/distribution-engine.ts` (generates ref — use parseReference/scheme for display only)
- Tests: update only assertions for user-facing strings and parseReference
- ESLint messages (protocol name)
- Docs (historical)

## Ref scheme (Phase 3)

- Add `lib/brand/reference-scheme.ts` — parseReference() accepts openheab://ref, executionos://ref, /api/public/clearing/, /public/v/
- Consumers: proof-share-bar, ProofShareModal, share-modal, aha-outcome-banner, PublicVerificationCopyRef, embed/status route, any page that parses ref from URL/input
