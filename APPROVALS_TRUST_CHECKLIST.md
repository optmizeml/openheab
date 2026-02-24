# Approvals Trust Checklist

## Overview

Phase 5 perfects the inline approvals UX to make approvals feel effortless and trustworthy. All approvals are handled inline within the chat interface, with automatic drawer opening, clear previews, and immediate feedback.

---

## Requirements Checklist

### ✅ 1. Approval Request Flow

**Requirement**: Any approval request must:
- Post chat message "I need your approval."
- Open drawer automatically
- Show preview + edit + approve/deny
- After approve: post "Approved. Continuing."

**Implementation**:
- ✅ Chat message posted when `assisted_execute_ready` event is detected
- ✅ Drawer opens automatically via `setDrawerOpen(true)` in event polling
- ✅ Preview shown in drawer with edit capability
- ✅ Approve/Deny buttons in drawer
- ✅ "Approved. Continuing." message posted after successful approval

**Files**:
- `components/executeos/chat-interface.tsx`: Event-to-message conversion, drawer opening
- `components/executeos/execution-drawer.tsx`: Preview, edit, approve/deny UI
- `app/api/goals/[id]/approve-step/route.ts`: Approval API with `execution_resumed` event

---

### ✅ 2. Preview & Edit

**Requirement**: Show preview of what will happen, allow editing before approval.

**Implementation**:
- ✅ Preview card shows:
  - Title (if available)
  - Content/text (editable)
  - Recipient (if email/DM)
  - Subject (if email)
  - Risk level indicator
- ✅ Edit button toggles textarea for editing content
- ✅ Edited content is sent to approval API as `editedDetails`

**Files**:
- `components/executeos/execution-drawer.tsx`: Preview UI with edit capability

---

### ✅ 3. Bulk Approvals

**Requirement**: Bulk approvals only for low-risk, include cap checks, show confirmation.

**Implementation**:
- ✅ `/api/goals/bulk-approve` endpoint created
- ✅ Only allows bulk approve for `riskLevel === 'low'`
- ✅ Checks daily execution cap before approving
- ✅ Returns remaining cap after approval
- ✅ Emits `execution_resumed` event with `bulk: true` flag

**Files**:
- `app/api/goals/bulk-approve/route.ts`: Bulk approval API with safeguards

**Note**: UI for bulk approve (e.g., checkbox selection in drawer) is not yet implemented. This can be added in a future enhancement.

---

### ✅ 4. Timeout/Invalidation Handling

**Requirement**: If approval times out or step invalidated, show calm message, update drawer state.

**Implementation**:
- ✅ Drawer checks for `event.data?.invalidated` flag
- ✅ Shows calm message: "This approval is no longer valid. The step may have been skipped or the goal status changed."
- ✅ Drawer state updates to show invalidated state

**Files**:
- `components/executeos/execution-drawer.tsx`: Invalidation state handling

**Note**: Backend logic to set `invalidated` flag (e.g., when goal status changes, step is skipped) is not yet implemented. This should be added to the execution engine.

---

## Message Flow

### Approval Request
1. Engine emits `assisted_execute_ready` event with preview data
2. Chat interface converts to message: "I need your approval."
3. Drawer opens automatically with preview
4. User can edit content (if editable)
5. User clicks Approve or Deny

### After Approval
1. API call to `/api/goals/[id]/approve-step`
2. API emits `execution_resumed` event with `approved: true`
3. Chat interface converts to message: "Approved. Continuing."
4. Execution resumes

### After Denial
1. User clicks Deny
2. Chat message: "Skipped this step."
3. Execution continues (step is skipped)

---

## Error Handling

### Failed Approval
- If API call fails, error message posted in chat: "Failed to approve: <error>"
- Drawer remains open for retry

### Cap Exceeded (Bulk)
- API returns 429 with message: "Bulk approve would exceed daily cap. X remaining, Y requested."
- User must approve fewer steps or wait for cap reset

### Invalidated Step
- Drawer shows invalidated message
- Approve/Deny buttons disabled (implicitly, via invalidated state)

---

## Future Enhancements

1. **Bulk Approve UI**: Add checkbox selection in drawer for multiple low-risk steps
2. **Approval Timeout**: Auto-invalidate approvals after N minutes of inactivity
3. **Approval History**: Show history of approved/denied steps in chat
4. **Approval Templates**: Save common edits as templates
5. **Approval Delegation**: Allow delegating approvals to other users (enterprise)

---

## Testing Checklist

- [ ] Single approval: request → preview → edit → approve → message
- [ ] Single approval: request → deny → message
- [ ] Bulk approval: multiple low-risk steps → cap check → approve → message
- [ ] Bulk approval: high-risk steps → blocked
- [ ] Invalidated step: status change → drawer shows invalidated message
- [ ] Error handling: API failure → error message in chat
- [ ] Cap exceeded: bulk approve → 429 error → clear message

---

## Deliverable

✅ `APPROVALS_TRUST_CHECKLIST.md` - This document
