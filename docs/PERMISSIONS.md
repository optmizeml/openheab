# Universal Permission Engine

## Overview

The Universal Permission Engine enables ExecuteOS to act as a permissioned "act-as-user" digital operator. It evaluates permissions **BEFORE** any external action is executed, ensuring safety and user control.

## Permission Primitives

Six core permission types:

- **READ**: Read data from provider (emails, calendar, files)
- **WRITE**: Create/update data (drafts, calendar events, files)
- **SEND**: Send messages (emails, Slack, etc.)
- **SUBMIT**: Submit forms, applications, posts
- **PAY**: Process payments, purchases
- **ADMIN**: Administrative actions (delete accounts, change settings)

## Scope Model

Permissions are scoped to:

- **service**: Provider/service name (gmail, slack, notion)
- **account**: Specific account identifier
- **workspace**: Workspace/team identifier
- **thread**: Conversation/thread identifier
- **task**: Task/goal identifier
- **timeWindow**: Time-based restrictions (start/end times, days of week)
- **rateLimits**: Rate limiting constraints (maxPerHour, maxPerDay, maxPerMonth)

## Permission Presets

Three presets available:

### Minimal
- Safe, read-only access
- No execution without explicit approval
- Grants: READ for gmail, calendar, slack

### Recommended (Default)
- Allows common actions with approval for risky operations
- Grants: READ, WRITE for gmail/calendar/slack/notion
- SEND with rate limits (10 per day for email)

### Power
- Advanced preset for power users
- Allows most actions with minimal approval
- Higher rate limits (50 emails per day, 20 browser submissions per day)

## Usage

### Check Permission

```typescript
import { checkPermission } from '@/lib/executeos/permissions/engine'

const result = await checkPermission(
  identityId,
  'gmail',
  'SEND',
  { service: 'gmail', rateLimits: { maxPerDay: 10 } }
)

if (result.allowed) {
  // Execute action
  if (result.requiresApproval) {
    // Request approval first
  }
} else {
  // Block action, show reason
}
```

### Grant Permission

```typescript
import { grantPermission } from '@/lib/executeos/permissions/engine'

await grantPermission(
  identityId,
  'gmail',
  'SEND',
  { service: 'gmail' },
  {
    rateLimit: { maxPerDay: 10 },
    isTemporary: false, // "Just this once" if true
  }
)
```

### Apply Preset

```typescript
import { applyPreset } from '@/lib/executeos/permissions/engine'

await applyPreset(identityId, 'recommended')
```

## Policy Evaluation

The permission engine evaluates:

1. **Permission existence**: Is the permission granted?
2. **Scope matching**: Does the grant scope match the requested scope?
3. **Expiration**: Is the grant still valid?
4. **Rate limits**: Are rate limits exceeded?
5. **Risk assessment**: Does the action require approval?

## Integration Points

- **Before Action Execution**: All external actions check permissions first
- **Router/Planner**: Validates action intents before planning
- **Connector Execution**: Native connectors check permissions
- **Browser Tasks**: Browser tasks require permissions

## Safety Rules

1. **Content ≠ Execution**: Content requests never require permissions
2. **Explicit Consent**: Execution requires explicit permission OR preset
3. **Proof Required**: All external actions must produce proof bundles
4. **No Silent Failures**: Permission denials are always surfaced
5. **Rate Limiting**: Rate limits prevent abuse
6. **Approval Gates**: Risky actions (PAY, ADMIN) always require approval
