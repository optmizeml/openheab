# Zero-Touch Execution Connectors — Connect Once, Run Forever

## Overview

ExecutionOS can execute delegated workflows automatically after a one-time connection (OAuth/API key) per tool. No credential stuffing, no bypassing MFA/CAPTCHA, only official APIs.

## How It Works

1. **Connect Once**: User connects a tool (Jira, Zendesk, Slack, etc.) via OAuth or API key
2. **Automatic Execution**: When a delegated workflow is accepted, ExecutionOS executes real actions via the connector
3. **Protocol Safety**: Execution is gated by guardian mode, finality, assumed state, reliance, and canonical status
4. **Idempotency**: All actions are idempotent and replay-safe

## Supported Connectors

### Ticketing
- **Jira**: Close tickets, add comments, update fields, transition issues
- **Zendesk**: Add internal notes, close tickets

### Communications
- **Slack**: Post messages to channels

### Identity
- **Okta**: Grant/revoke access (strict gates)
- **Microsoft**: Post Teams messages, attach Outlook notes
- **Google**: Post references (Gmail/Chat)

### Accounting
- **Xero**: Attach reference notes, mark invoices paid (strict gates)

## Connecting a Connector

### OAuth Flow

1. Navigate to `/org/[id]/integrations/connectors`
2. Click "Connect" on the desired connector
3. Authorize in the provider's OAuth flow
4. Redirected back with connection active

### API Key Flow

1. Navigate to `/org/[id]/integrations/connectors`
2. Click "Connect" on a connector that supports API keys
3. Enter API key or webhook URL
4. Connection stored encrypted

## Policy Gates

Execution is gated by protocol safety rules:

### Guardian Mode
- **Normal**: All actions allowed (subject to other gates)
- **Degraded**: Only proof propagation actions (comment/note/message)
- **Unsafe**: Only proof propagation actions
- **Halted**: All actions blocked

### Finality
- **Soft**: Only assist actions (comment/note) unless enforce mode + native authority
- **Firm**: Destructive actions allowed if enforce mode + native authority
- **Irreversible**: Destructive actions allowed (subject to other gates)

### Assumed/Reliance
- **Assumed=true**: Block business operations, allow only reference attachment
- **Must_rely**: Block business operations, allow only reference attachment

### Canonical
- **Non-canonical**: Block destructive actions, allow only assist reference

### Connection Status
- **Not active**: Return `connect_required`, set delegation intent to review

## Troubleshooting

### Needs Reauth

If token refresh fails or provider returns `invalid_grant`:
1. Connection status changes to `needs_reauth`
2. UI shows "Reconnect" button
3. Click to reauthorize

### Connection Test Failed

1. Check connector configuration (base URL, API token)
2. Verify OAuth scopes are correct
3. Check provider API status
4. Review connector events for error details

### Actions Not Executing

1. Check guardian mode (must be `normal`)
2. Check finality (must be `firm` or `irreversible` for destructive actions)
3. Check if operational state is `assumed` or `must_rely` (blocks business operations)
4. Check if operational state is `canonical` (required for destructive actions)
5. Verify connection is `active`

## Idempotency

All adapter actions are idempotent:
- Actions are recorded in `adapter_action_records` with idempotency key
- Re-running a delegation does not duplicate actions
- Idempotency key: `authoritative_state_id + action + external_record_id`

## Rate Limiting

Each connector has rate limits to avoid provider bans:
- Jira: 2 requests/second
- Zendesk: 4 requests/second
- Slack: 1 request/second
- Google/Microsoft/Okta/Xero: 1-2 requests/second

Rate-limited requests return error with `retryAfter` seconds.

## Token Refresh

OAuth tokens are automatically refreshed:
- Refresh attempted if token expires within 5 minutes
- On refresh failure, connection marked `needs_reauth`
- Health check cron runs periodically to refresh tokens

## Security

- **Secrets encrypted**: AEAD AES-256-GCM with associated data binding
- **No PII in logs**: Secrets never logged
- **RLS enforced**: Service role only access
- **Protocol compliant**: External routes remain OperationalState-only

## What Actions Are Enabled

Each connector card shows supported actions:
- **Jira**: Close ticket, Add comment, Update field, Transition issue
- **Zendesk**: Add internal note, Close ticket
- **Slack**: Post message
- **Okta**: Grant access, Revoke access, Post reference
- **Microsoft**: Post message, Attach reference note
- **Google**: Post reference
- **Xero**: Attach reference note, Mark invoice paid

## Monitoring

View connector events in the dashboard:
- Connection/disconnection events
- Action execution/failure events
- Token refresh events
- Error events with details

Last 50 events shown in the events table.
