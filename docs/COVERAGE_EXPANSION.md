# AUTONOMOUS COVERAGE EXPANSION

## Overview

ExecutionOS continuously increases the user's protection coverage over time without requiring API integrations. The system discovers new "surfaces" worth watching (accounts/sites), asks for login only when necessary, proposes high-confidence guards, and quietly expands coverage without user work.

## Architecture

### PHASE 1: Coverage Map Model

**Database Tables:**
- `coverage_surfaces`: Tracks connected surfaces (billing portals, email inboxes, etc.)
- `coverage_suggestions`: Proposes new surfaces to connect

**Migration:** `supabase/migrations/111_coverage_expansion.sql`

### PHASE 2: Discovery Sources (No APIs)

**Discovery Jobs:**
- **Browser-based**: When user connects any domain, infer related portals (account → billing → invoices → subscriptions)
- **Email-based**: Search Gmail for receipt patterns, extract domain hints (only hostname, no merchant names)
- **Device session inventory**: If domain session exists, mark surface as connected

**Cron Job:** `/api/cron/coverage-discovery` (runs every 6 hours)

### PHASE 3: Auto "Next Best Guard" Proposals

**Guard Proposal Generator:**
- Combines CoverageSuggestions + RiskSignals + DomainReliability
- Prioritizes highest confidence + highest impact
- Never asks user to connect too many at once
- One-click activation creates Guard/Responsibility

**API:** `/api/coverage/proposals`

### PHASE 4: Single-Click Connect + Continue

**Flow:**
1. User clicks "Connect" on suggested surface
2. Start connect session for that domain
3. After completion, auto-runs passive scan
4. Immediately generates/updates risk signals + proposals

**API:** `/api/coverage/connect`

### PHASE 5: Coverage Health UI

**Dashboard Component:** `components/coverage/coverage-health.tsx`

**Displays:**
- Coverage Meter: Connected / Needs attention / Watching
- Suggested Protections: Expand coverage with one click
- Consumer-friendly language (no technical wording)

**API:** `/api/coverage/stats`

### PHASE 6: Monitor Integration

**Automatic Monitor Creation:**
For connected surfaces, automatically creates low-frequency watchers:
- Invoices download
- Refund checks
- Subscription renewal detection
- Billing issue detection

Uses adaptive schedule from domain reliability.

**File:** `lib/coverage/monitor-integration.ts`

### PHASE 7: Safety + Rate Limits

**Limits:**
- Max 1 new connect suggestion prompt per day (unless user opens suggestions)
- Max 3 simultaneous "needs_you" items
- Degrade suggestions if domain reliability unstable

**Implementation:** Rate limiting in `getGuardProposalsForDashboard()`

### PHASE 8: Telemetry

**Tracked Events:**
- `suggestion_shown`
- `suggestion_clicked`
- `surface_connected`
- `guard_activated_from_suggestion`
- `coverage_expanded`

**Implementation:** Uses existing `trackEvent()` system

## Usage

### For Users

1. Connect your first account (e.g., Gmail, Netflix)
2. Over 7 days, ExecutionOS will propose 3-5 more relevant surfaces
3. Click "Connect" to expand protection coverage
4. Guards run quietly in the background

### For Developers

**Add new discovery source:**
1. Add discovery logic to `lib/coverage/discovery.ts`
2. Update cron job in `app/api/cron/coverage-discovery/route.ts`

**Add new surface type:**
1. Update `surface_type` enum in migration
2. Add monitor configs in `lib/coverage/monitor-integration.ts`
3. Update UI components to handle new type

**Customize guard proposals:**
- Edit `lib/coverage/guard-proposals.ts`
- Adjust scoring algorithm in `calculateProposalScore()`

## Privacy & Safety

- **No API keys required**: Uses browser sessions and email patterns
- **No scraping sensitive data**: Only extracts domain hints, not merchant names or amounts
- **Always ask before irreversible actions**: Requires `confirm_commit` for any destructive operations
- **Privacy-first language**: Uses "potential / worth checking" instead of definitive claims

## Testing

**Manual Test Flow:**
1. Connect Gmail account
2. Wait for email discovery to find receipt patterns
3. Check dashboard for suggested protections
4. Click "Connect" on a suggestion
5. Verify guard and monitors are created
6. Check coverage stats update

**Automated Tests:**
- Unit tests for discovery logic
- Integration tests for guard proposal generation
- E2E tests for connect flow

## Future Enhancements

- Machine learning to improve suggestion confidence
- Cross-user pattern recognition (anonymized)
- Integration with more discovery sources
- Custom guard templates per domain
