# PHASE 23 — TEAM WORKSPACES + HANDOFFS

## Overview

Team workspaces with shared responsibilities, task handoffs, and multi-level approval chains for enterprise collaboration.

## Features

### Team Workspaces
- **Create Workspaces**: Organize teams and projects
- **Member Management**: Add members with roles (owner, admin, member, viewer)
- **Shared Responsibilities**: Assign tasks to multiple team members
- **Role-Based Access**: Permissions based on workspace role

### Task Handoffs
- **Create Handoffs**: Hand off tasks to teammates
- **Accept/Reject**: Recipients can accept or reject handoffs
- **Track Status**: Monitor handoff lifecycle
- **Handoff Events**: Complete audit trail of handoff actions

### Approval Chains
- **Multi-Level Approvals**: Create approval chains with multiple levels
- **Manager/Legal Approval**: Support for manager and legal approval workflows
- **Approval Tracking**: Track approvals at each level
- **Automatic Progression**: Move to next level when current level approved

## Files

- `lib/executeos/team/workspaces.ts` - Workspace management
- `lib/executeos/team/handoffs.ts` - Task handoffs
- `lib/executeos/team/approvals.ts` - Approval chains
- `supabase/migrations/050_team_workspaces_handoffs.sql` - Database schema

## Workspace Roles

- **owner**: Full control, can delete workspace
- **admin**: Can manage members and settings
- **member**: Can create handoffs and responsibilities
- **viewer**: Read-only access

## Handoff Lifecycle

1. **Created**: Handoff request created
2. **Pending**: Waiting for recipient response
3. **Accepted**: Recipient accepted, work in progress
4. **Completed**: Task completed
5. **Rejected**: Recipient rejected (with reason)

## Approval Chain Flow

1. **Request Created**: Approval request created, approvals for first level created
2. **Level 0 Approval**: Approvers at level 0 approve/reject
3. **Level Progression**: When level has required approvals, move to next level
4. **Final Approval**: When all levels approved, request approved
5. **Rejection**: Any rejection at any level rejects entire request

## Database Schema

### `workspaces`
- `id`: Workspace ID
- `name`: Workspace name
- `description`: Workspace description
- `owner_id`: Owner user ID
- `created_at`: Creation time
- `updated_at`: Last update time

### `workspace_members`
- `id`: Member ID
- `workspace_id`: Workspace reference
- `user_id`: User ID
- `role`: owner, admin, member, viewer
- `permissions`: JSONB additional permissions
- `joined_at`: Join time

### `shared_responsibilities`
- `id`: Responsibility ID
- `workspace_id`: Workspace reference
- `title`: Responsibility title
- `description`: Description
- `assigned_to`: JSONB array of user IDs
- `due_date`: Due date
- `status`: pending, in_progress, completed
- `priority`: low, medium, high

### `handoffs`
- `id`: Handoff ID
- `workspace_id`: Workspace reference
- `from_user_id`: User handing off
- `to_user_id`: User receiving
- `task_id`: Task being handed off
- `task_title`: Task title
- `task_description`: Task description
- `context`: Additional context
- `priority`: low, medium, high
- `status`: pending, accepted, rejected, completed
- `created_at`: Creation time
- `accepted_at`: Acceptance time
- `rejected_at`: Rejection time
- `completed_at`: Completion time
- `rejection_reason`: Reason for rejection

### `handoff_events`
- `id`: Event ID
- `handoff_id`: Handoff reference
- `type`: created, accepted, rejected, completed, updated
- `user_id`: User who performed action
- `message`: Event message
- `metadata`: JSONB additional metadata
- `created_at`: Event time

### `approval_chains`
- `id`: Chain ID
- `workspace_id`: Workspace reference
- `name`: Chain name
- `description`: Description
- `levels`: JSONB array of ApprovalLevel

### `approval_requests`
- `id`: Request ID
- `workspace_id`: Workspace reference
- `chain_id`: Approval chain reference
- `requestor_id`: User requesting approval
- `item_type`: task, execution, expense, document, other
- `item_id`: Item being approved
- `item_title`: Item title
- `item_description`: Item description
- `status`: pending, approved, rejected, cancelled
- `current_level`: Current approval level
- `created_at`: Request time
- `completed_at`: Completion time

### `approvals`
- `id`: Approval ID
- `request_id`: Request reference
- `level`: Approval level
- `approver_id`: User approving
- `status`: pending, approved, rejected
- `comment`: Approval comment
- `created_at`: Creation time
- `decided_at`: Decision time

## Usage

```typescript
// Create workspace
const workspace = await createWorkspace('Engineering Team', ownerId)

// Add member
await addWorkspaceMember(workspaceId, userId, 'member', ownerId)

// Create handoff
const handoff = await createHandoff(
  workspaceId,
  fromUserId,
  toUserId,
  taskId,
  'Complete project',
  {
    context: 'Project context',
    priority: 'high',
  }
)

// Accept handoff
await acceptHandoff(handoffId, toUserId)

// Create approval chain
const chain = await createApprovalChain(
  workspaceId,
  'Manager + Legal Approval',
  [
    {
      level: 0,
      approvers: ['manager-1'],
      requiredApprovals: 1,
    },
    {
      level: 1,
      approvers: ['legal-1'],
      requiredApprovals: 1,
      role: 'legal',
    },
  ]
)

// Request approval
const request = await requestApproval(
  workspaceId,
  chainId,
  requestorId,
  'execution',
  'exec-123',
  'Execute action'
)

// Approve request
await approveRequest(requestId, approverId, 'Looks good')
```

## Dev Verification Checklist

- [ ] Run migration: `050_team_workspaces_handoffs.sql`
- [ ] Test workspace creation
- [ ] Test role permissions
- [ ] Test handoff creation and acceptance
- [ ] Test approval chain flow
- [ ] Verify handoff events created
- [ ] Run tests: `npm test tests/team-workspaces-handoffs.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/team-workspaces-handoffs.test.ts
```
