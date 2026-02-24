# Phase 3 Audit: Assisted Execution

## Current State Analysis

### ✅ What EXISTS

1. **Approval Infrastructure**
   - ✅ `app/api/actions/[id]/approve/route.ts` - Approve individual actions
   - ✅ Execution policy marks steps as `ask_user` when approval needed
   - ✅ Execution Queue shows "Approve Step" button for ask_user steps
   - ✅ Browser execution has approval gates
   - ✅ Events: `assisted_execute_ready`, `browser_operator_ready`

2. **Execution Policy**
   - ✅ Determines when approval is needed (high-risk, irreversible, missing integration)
   - ✅ Emits `execution_paused` events with user action required

### ❌ What's MISSING

1. **Action Preview UI**
   - ❌ No preview showing what will happen before approval
   - ❌ No "This email will be sent to X" preview
   - ❌ No preview for browser actions

2. **Enhanced Approval UI**
   - ⚠️ Basic "Approve Step" button exists but no preview
   - ❌ No modal/dialog showing action details
   - ❌ No ability to edit before approving

3. **Bulk Approve**
   - ❌ No bulk approve functionality
   - ❌ No safeguards (caps, rate limiting) for bulk operations

4. **Human-in-Loop DM Mode (Instagram)**
   - ❌ No Instagram DM handling
   - ❌ No "prepare message, copy/open link, mark sent" flow
   - ❌ No "paste reply -> suggested response" flow

## Phase 3 Requirements vs Current State

| Requirement | Status | Notes |
|------------|--------|-------|
| Approval UI for ask_user steps | ⚠️ Partial | Button exists, but no preview |
| Action preview ("This email will be sent to X") | ❌ Missing | Need to generate and show previews |
| Bulk approve with safeguards | ❌ Missing | Need API + UI |
| Human-in-loop DM mode (Instagram) | ❌ Missing | Need Instagram DM handling |

## Implementation Plan

### 1. Action Preview System
- Create `lib/executeos/action-preview.ts`:
  - `generateActionPreview()` - Generate preview for any action type
  - Support: email.send, browser actions, form submissions
- Store preview in step metadata or events

### 2. Enhanced Approval UI
- Create `components/executeos/approval-modal.tsx`:
  - Shows action preview
  - Shows what will happen
  - Approve/Deny buttons
  - Optional: Edit before approve
- Integrate into Execution Queue

### 3. Bulk Approve
- Create `app/api/goals/[id]/bulk-approve/route.ts`:
  - Accept array of step IDs
  - Check caps before approving
  - Rate limit approvals
  - Execute approved steps
- Add UI in Execution Queue

### 4. Instagram DM Mode
- Create `lib/executeos/instagram-dm.ts`:
  - `prepareDMMessage()` - Generate DM content
  - `getDMDeepLink()` - Generate Instagram deep link
  - `markDMSent()` - Mark as sent after user sends
  - `suggestReply()` - Generate reply suggestion from pasted text
- Add UI component for DM workflow
