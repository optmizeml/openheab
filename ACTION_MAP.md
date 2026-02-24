# Action Map

## Overview

Standardizes common tasks across systems (CRM, PM, Social) and routes to appropriate connector (native or browser fallback).

## Architecture

**File**: `lib/executeos/action-map.ts`

### Action Categories

1. **CRM** (`crm`)
2. **Project Management** (`pm`)
3. **Social Media** (`social`)

## CRM Actions

### create_contact
Create a new contact in CRM.

**Native Connectors**: HubSpot, Pipedrive, Salesforce
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

**Input**:
```typescript
{
  name: string
  email: string
  company?: string
  phone?: string
  customFields?: object
}
```

**Output**:
```typescript
{
  contactId: string
  link?: string
}
```

### update_contact
Update an existing contact.

**Native Connectors**: HubSpot, Pipedrive, Salesforce
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

### create_deal
Create a new deal/opportunity.

**Native Connectors**: HubSpot, Pipedrive, Salesforce
**Browser Fallback**: ✅ Yes
**Risk Level**: Medium
**Requires Approval**: ✅ Yes

### move_stage
Move deal to new stage.

**Native Connectors**: HubSpot, Pipedrive, Salesforce
**Browser Fallback**: ✅ Yes
**Risk Level**: Medium
**Requires Approval**: ✅ Yes

### log_activity
Log activity/note to contact or deal.

**Native Connectors**: HubSpot, Pipedrive, Salesforce
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

## Project Management Actions

### create_task
Create a new task.

**Native Connectors**: Jira, Asana, Trello
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

**Input**:
```typescript
{
  title: string
  description?: string
  assignee?: string
  dueDate?: string
  project?: string
}
```

**Output**:
```typescript
{
  taskId: string
  link?: string
}
```

### update_task
Update an existing task.

**Native Connectors**: Jira, Asana, Trello
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

### assign_task
Assign task to user.

**Native Connectors**: Jira, Asana, Trello
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

### move_status
Move task to new status/column.

**Native Connectors**: Jira, Asana, Trello
**Browser Fallback**: ✅ Yes
**Risk Level**: Medium
**Requires Approval**: ✅ Yes

## Social Media Actions

### draft_post
Draft a social media post.

**Native Connectors**: None (yet)
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

**Input**:
```typescript
{
  platform: 'twitter' | 'linkedin' | 'instagram' | 'facebook'
  content: string
  media?: string[]
}
```

### schedule_post
Schedule a post (if API available).

**Native Connectors**: None (yet)
**Browser Fallback**: ❌ No (too complex)
**Risk Level**: Medium
**Requires Approval**: ✅ Yes

### post_now
Post immediately (via browser fallback).

**Native Connectors**: None
**Browser Fallback**: ✅ Yes
**Risk Level**: High
**Requires Approval**: ✅ Yes

### fetch_metrics
Fetch post metrics (if available).

**Native Connectors**: None
**Browser Fallback**: ✅ Yes
**Risk Level**: Low
**Requires Approval**: No

## Usage

### Execute Action

```typescript
import { executeAction } from '@/lib/executeos/action-map'

const result = await executeAction('crm', 'create_contact', {
  name: 'John Doe',
  email: 'john@example.com',
  company: 'Acme Corp',
}, userId, { requireApproval: false })
```

### Resolve Connector

```typescript
import { resolveConnectorForAction } from '@/lib/executeos/action-map'

const { connector, isFallback, mapping } = await resolveConnectorForAction('crm', 'create_contact', userId)

if (isFallback) {
  // Browser connector will be used
  console.log('Using browser fallback')
}
```

## Connector Resolution Logic

1. **Check native connectors** in order:
   - Try each connector in `nativeConnectors` array
   - Check if connector is connected (health check)
   - Use first healthy connector

2. **Fallback to browser** if:
   - No native connector available
   - No native connector is connected
   - `browserFallback: true` in mapping

3. **Error** if:
   - No connector available
   - Browser fallback not allowed

## Status

✅ **Complete**: Action Map
- CRM actions (5)
- PM actions (4)
- Social actions (4)
- Connector resolution
- Browser fallback logic

---

**File**: `lib/executeos/action-map.ts`
