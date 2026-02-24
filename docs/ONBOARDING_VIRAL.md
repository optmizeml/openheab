# Permissions-Fast Onboarding

## Overview

3-screen onboarding flow that gets users to their first "holy sh*t" moment in <60 seconds.

## Flow

### Screen 1: Pick First Win

User selects one task:
- **Email follow-up**: Send follow-up emails to recent contacts
- **Schedule**: Create calendar events from messages
- **CRM update**: Update CRM from email/calendar
- **Job apply**: Fill out job application forms
- **Content posting**: Post content to social media

### Screen 2: Connect Account(s)

User connects required accounts:
- **OAuth flow**: Google, Microsoft, Slack, etc.
- **OR**: Pair Chrome extension for browser tasks

### Screen 3: Run First Task

System executes first task and shows:
- **Handled summary**: What was done
- **Proof items**: IDs, screenshots, links
- **Next suggestion**: Optional follow-through

## Implementation

### Screen 1: Task Selection

```typescript
const FIRST_WIN_TASKS = {
  'email-followup': {
    title: 'Email Follow-up',
    description: 'Send follow-up emails to recent contacts',
    requiredAccounts: ['gmail'],
    requiredPermissions: ['SEND'],
  },
  'schedule': {
    title: 'Schedule',
    description: 'Create calendar events from messages',
    requiredAccounts: ['calendar'],
    requiredPermissions: ['WRITE'],
  },
  // ...
}
```

### Screen 2: Account Connection

```typescript
// OAuth flow
const account = await connectAccount(identityId, 'gmail', {
  scopes: ['send', 'read'],
})

// Apply permissions
await applyPreset(identityId, 'recommended')
```

### Screen 3: Execute First Task

```typescript
// Execute task
const result = await executeFirstWinTask(taskType, identityId)

// Show proof
showProofReceipt(result.proofs)
```

## First Win Recipes

### Email Follow-up

1. Get recent contacts from Gmail
2. Generate follow-up email drafts
3. Send emails (with approval)
4. Show proof: Email IDs, sent count

### Schedule

1. Extract events from messages
2. Create calendar events
3. Show proof: Calendar event links

### CRM Update

1. Extract contact info from emails
2. Update CRM records
3. Show proof: CRM record IDs

## Referral Loop

After first proof:

1. **Share option**: "Share what it handled"
2. **Public proof page**: Optional public link
3. **Referral code**: User gets referral code
4. **Viral mechanics**: "Time saved this week" counter

### Proof Page

```
/share/proof/{proofId}

- What was handled
- Proof items (screenshots, links)
- "Try ExecuteOS" CTA
```

## Success Metrics

- **Time to first success**: <60 seconds
- **Completion rate**: >80%
- **Referral rate**: >20%
- **Retention**: >70% day 7

## Integration Points

- **Identity Vault**: Creates default identity
- **Permission Engine**: Applies recommended preset
- **Action Resolver**: Resolves first win task
- **Proof Bundles**: Generates proof receipt
