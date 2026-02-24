# Protocol Distribution Layer (PDL)

## Overview

The Protocol Distribution Layer (PDL) makes ExecutionOS references automatically appear in external artifacts (messages, documents, records, invoices, tickets, CRM notes, webhook payloads), turning ExecutionOS from software into ambient infrastructure.

## Principles

- **No PII**: References contain only execution_event_id and receipt_hash (fingerprints)
- **Deterministic**: Same event always produces same reference
- **Verifiable**: References can be verified without authentication
- **Ignorable but useful**: References don't alter meaning of host document
- **Never marketing**: Neutral, factual format only
- **Derived from execution**: References always link to actual execution_event

## Reference Formats

### Human-Readable Block

```
[Execution Reference]
Event: {execution_event_id}
State: {state}
Finality: {finality}
Canonical: {true|false}
Reliance: {level}
Verify: {verify_url}
Hash: {receipt_hash}
```

### Compact Reference

```
[Execution Reference: {execution_event_id}.{receipt_hash}] Verify: {verify_url}
```

### Machine Reference

```
executionos://ref/{execution_event_id}.{receipt_hash}
```

## Connector Injection

References are appended (append-only, non-destructive) to external artifacts:

- **Slack**: Appended at end of message/thread
- **Jira**: Appended as comment
- **Zendesk**: Appended as internal note
- **Salesforce**: Appended as CaseComment
- **Google**: Appended as email footer or doc comment
- **Microsoft Teams**: Appended as reply
- **Stripe**: Added to metadata only (no text modification)
- **Okta**: Added to profile note only

### Reference Mode Settings

Per connection (`org_connections.execution_reference_mode`):
- `off`: No references injected
- `compact`: Minimal reference (default)
- `full`: Human-readable block

Org-level settings (`org_reference_settings`):
- `attach_references`: Enable/disable reference distribution
- `allow_compact`: Allow compact references
- `allow_full`: Allow full references
- `allow_pre_final`: Allow references for soft/firm finality (default: false, requires firm+)

## Guardian Safety

- **Guardian degraded**: Only compact references allowed
- **Guardian unsafe/halted**: Reference distribution disabled
- **Finality < firm**: Requires `allow_pre_final` setting

## Document & Export Embedding

### PDF Footer
```
Execution Reference: executionos://ref/{execution_event_id}.{receipt_hash}
```

### JSON Export
```json
{
  "_execution_reference": "executionos://ref/{execution_event_id}.{receipt_hash}"
}
```

### CSV Comment
```csv
# Execution Reference: [Execution Reference: {execution_event_id}.{receipt_hash}] Verify: {verify_url}
```

### Webhook Payload
```json
{
  "_execution_reference": "executionos://ref/{execution_event_id}.{receipt_hash}"
}
```

## Sidecar Ambient Detection

The sidecar extension detects reference blocks on webpages (visible DOM only, no background crawling):

- Shows indicator: "Verifiable operational outcome detected"
- Click → opens verify page
- No scanning outside visible DOM
- No background crawling

## Passive Cross-Org Propagation

When a reference is verified by a different organization:

- Recorded in `reference_observations` table
- Used ONLY for reputation & network strength metrics
- No PII, no tracking
- Channel types: `web`, `email`, `ticket`, `document`

## Webhook Headers

External webhooks include compatibility headers:

- `X-ExecutionOS-Ref`: Machine reference
- `X-ExecutionOS-Behavior`: Compatibility behavior mode
- `X-ExecutionOS-Authority`: `advisory` or `authoritative`
- `X-ExecutionOS-Reference-State`: `shared` or `unilateral`
- `X-ExecutionOS-Reference`: `backbone` or `stable` (reputation)

## Organization Settings

Settings page (`/org/[id]/integrations/execution/settings`):

- **Protocol Distribution** section:
  - [ ] Attach references to outbound artifacts
  - [ ] Allow compact references
  - [ ] Allow full references
  - [ ] Allow pre-final references (soft/firm)

Guardian mode affects available options:
- Degraded: Only compact allowed
- Unsafe/Halted: Distribution disabled

## API

### GET/POST `/api/org/[id]/execution/settings/reference`

Get/update organization reference distribution settings.

**Response:**
```json
{
  "attach_references": true,
  "allow_compact": true,
  "allow_full": false,
  "allow_pre_final": false
}
```

## Safety Constraints

- Execution remains scope-gated, contract-gated, and guardian-gated
- References never modify existing user text (append-only)
- References never alter meaning of host document
- References can be disabled per connector or org-wide
- No PII in references (fingerprint-only)
- References are reversible/removable

## Done Condition

A company sends a ticket/email/document produced after execution.
The recipient sees a neutral reference.
They click verify.
They reach the install page naturally.

ExecutionOS spreads without being pitched.
