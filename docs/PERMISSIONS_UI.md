# Permission Cards UI

## Overview

Permission Cards provide fast, clear, viral permission requests with time/scope bounds and one-tap approve.

## Features

### 1. Time-Bounded Permissions

- **1 hour** - Short-term access
- **24 hours** - Daily access
- **7 days** - Weekly access
- **30 days** - Monthly access
- **Forever** - Permanent access (requires explicit confirmation)

### 2. Scope-Bounded Permissions

- **Service** - Which service (Gmail, Calendar, etc.)
- **Account** - Which account
- **Workspace** - Which workspace
- **Thread** - Which conversation thread
- **Task** - Which specific task
- **Time Window** - When it expires
- **Rate Limits** - Per hour/day limits

### 3. One-Tap Approve

- Single button to approve
- Duration selector
- Instant feedback
- Undo capability

### 4. Preview Content

Shows what will happen:
- **Email**: Recipient, subject, body preview
- **Browser**: URL, form fields
- **Payment**: Amount, recipient
- **Calendar**: Event details

### 5. Risk Label

- **Low Risk** - Green badge (read-only, drafts)
- **Medium Risk** - Yellow badge (sends, submissions)
- **High Risk** - Red badge (payments, irreversible)

### 6. Undo/Mitigation

- Undo button after approval
- Mitigation link for risky actions
- Audit log of all actions

## Usage

```tsx
import { PermissionCard } from '@/components/executeos/permission-card'

<PermissionCard
  id="perm-123"
  title="Send Email"
  description="Let me send an email to john@example.com"
  primitive="SEND"
  scope={{
    service: 'gmail',
    account: 'account-123',
    task: 'task-456',
    timeWindow: {
      duration: 60, // minutes
    },
    rateLimits: {
      perDay: 10,
    },
  }}
  preview={{
    recipient: 'john@example.com',
    subject: 'Project Update',
    content: 'Hi John, here\'s the update...',
  }}
  riskLevel="medium"
  onApprove={async (duration, scope) => {
    // Grant permission
    await grantPermission('perm-123', duration, scope)
  }}
  onDeny={async () => {
    // Deny permission
    await denyPermission('perm-123')
  }}
  showUndo={true}
  onUndo={async () => {
    // Revoke permission
    await revokePermission('perm-123')
  }}
/>
```

## Integration Points

- **Permission Engine**: Checks permissions before actions
- **Approval Flow**: Shows permission cards when needed
- **Audit Log**: Tracks all permission grants/revocations
- **Settings**: Manage permissions in settings page

## Examples

### Email Send Permission
```tsx
<PermissionCard
  title="Send Email"
  description="Let me send an email to your client"
  primitive="SEND"
  scope={{ service: 'gmail' }}
  preview={{
    recipient: 'client@example.com',
    subject: 'Project Proposal',
  }}
  riskLevel="medium"
/>
```

### Browser Operation Permission
```tsx
<PermissionCard
  title="Operate Browser"
  description="Let me fill and submit this form"
  primitive="SUBMIT"
  scope={{ service: 'browser', task: 'task-123' }}
  preview={{
    url: 'https://example.com/form',
  }}
  riskLevel="high"
/>
```

### Payment Permission
```tsx
<PermissionCard
  title="Process Payment"
  description="Let me pay the invoice"
  primitive="PAY"
  scope={{ service: 'stripe' }}
  preview={{
    amount: '$100.00',
    recipient: 'Vendor Inc.',
  }}
  riskLevel="high"
  requiresApproval={true}
/>
```

## Best Practices

1. **Always show preview** - User should know what will happen
2. **Default to shortest duration** - 24 hours unless user chooses longer
3. **Require approval for high-risk** - Payments, irreversible actions
4. **Show audit log** - Transparency builds trust
5. **Enable undo** - Users can revoke permissions
6. **Clear scope** - User should understand what's being accessed
