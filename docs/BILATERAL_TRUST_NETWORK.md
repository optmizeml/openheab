# Bilateral Trust Network (BTN)

## Overview
ExecutionOS acts as a **neutral verification layer** that two independent organizations can rely on simultaneously. Shared verification lets counterparties accept ExecutionOS state instead of negotiating manually. This is **shared operational truth**, not messaging or workflow automation.

## Implementation Summary

### SECTION 1: Counterparty link model ✅
**Migration 136**:
- **counterparty_links**: org_a_id, org_b_id, relationship_type (vendor | customer | partner | platform), trust_mode (observe | assist | enforce). Two organizations connected through ExecutionOS.
- **shared_subjects**: counterparty_link_id, subject_type, subject_fingerprint, authoritative_state_id, last_synced_at. Shared operational objects between the two orgs.

### SECTION 2: Mutual state acceptance ✅
- **state_acceptance_policies**: organization_id, subject_type, minimum_confidence, accepted_from_executionos (boolean), auto_accept_actions (array: pay_invoice, close_ticket, grant_access, approve_refund, cancel_subscription).
- If enabled, org automatically accepts verified state without human review.
- `lib/bilateral/acceptance-policies.ts`: getAcceptancePolicy, acceptsVerifiedState, upsertStateAcceptancePolicy.

### SECTION 3: Shared state broadcast ✅
When authoritative state changes (in `lib/authority/authority-service.ts` upsertAuthoritativeState):
1. Identify linked counterparties (getLinksForOrganization).
2. Check acceptance policy (acceptsVerifiedState).
3. If accepted → insert **bilateral_confirmations** (authoritative_state_id, counterparty_link_id, org_a_action, org_b_action, confirmed_at) and upsert shared_subjects with new state.
- Example: Customer cancellation verified → vendor automatically closes subscription when vendor has acceptance policy.

### SECTION 4: Dispute elimination mode ✅
- **dispute_override_rules**: organization_id, subject_type, fallback_mode (manual_review | executionos_final).
- If executionos_final: ExecutionOS authoritative state is the final operational decision; disputes do not open tickets.
- `lib/bilateral/dispute-override.ts`: getDisputeFallbackMode, isExecutionOsFinal, upsertDisputeOverrideRule.

### SECTION 5: Operational handshake ✅
- **POST /api/bilateral/handshake**
  - Body: org_a, org_b, optional subject_type, optional subject_fingerprint, optional relationship_type, optional trust_mode.
  - Creates counterparty link and optionally adds shared subject. Returns link_id, org_a_id, org_b_id, relationship_type, trust_mode, shared_subjects.

### SECTION 6: Economic effect ✅
- **network_acceptance_events**: subject_type, prevented_manual_reviews, prevented_disputes, automated_transactions, event_at.
- Tracks value creation of shared trust.
- `lib/bilateral/network-metrics.ts`: getNetworkAcceptanceSummary(since?).

### SECTION 7: Done condition ✅
Two independent companies can:
- Cancel services
- Approve invoices
- Confirm refunds
- Grant access  

without emailing, calling, or manually confirming, because both accept ExecutionOS verification. ExecutionOS becomes a **coordination protocol** between organizations.

## Key files

- `supabase/migrations/136_bilateral_trust_network.sql`
- `lib/bilateral/types.ts`
- `lib/bilateral/counterparty-links.ts`
- `lib/bilateral/acceptance-policies.ts`
- `lib/bilateral/shared-state-broadcast.ts`
- `lib/bilateral/dispute-override.ts`
- `lib/bilateral/network-metrics.ts`
- `app/api/bilateral/handshake/route.ts`
- `lib/authority/authority-service.ts` (calls broadcastStateToCounterparties on state upsert)

## Flow

1. **Handshake**: POST /api/bilateral/handshake with org_a, org_b, subject_type → link + shared subject channel.
2. **Acceptance**: Each org sets state_acceptance_policies (accepted_from_executionos, auto_accept_actions) for subject types.
3. **Verification**: When ExecutionOS verifies an outcome (e.g. subscription cancelled), it upserts authoritative_states and notifies subscriptions (ELIL).
4. **Broadcast**: Same upsert triggers broadcastStateToCounterparties; linked counterparties with acceptance policies receive bilateral_confirmations and shared_subjects are updated.
5. **Disputes**: If dispute_override_rules fallback_mode is executionos_final, ExecutionOS state is final; no manual dispute ticket.
