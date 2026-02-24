# Phase 3 Testing Guide: Assisted Execution

## Overview
Phase 3 adds approval UI with previews, bulk approve, and Instagram DM human-in-loop mode.

## Prerequisites
- Phase 1 and Phase 2 completed
- Migrations run: `017_phase1_plan_step_created.sql`, `018_follow_ups.sql`
- Gmail connected (for email approval testing)
- Test user with PRO or ELITE plan

## Test 1: Action Preview for Email Steps

### Steps
1. Create a GET_CLIENTS goal with test leads
2. Wait for execution to start
3. If a step requires approval (ask_user or assisted_execute mode):
   - Click "Review & Approve" button
   - **Expected**: Modal opens showing:
     - Email preview (To, Subject, Body)
     - Risk level badge
     - Edit capability (can edit subject/body)
4. Edit the email subject/body
5. Click "Approve"
   - **Expected**: 
     - Modal closes
     - Step status changes to "running" then "completed"
     - Event appears in timeline: "Step X approved for execution"
     - Email is sent with edited content

### Verify
- Preview shows correct recipient email
- Preview shows draft subject and body
- Edits are saved and used in execution
- Approval event is logged

## Test 2: Browser Action Preview

### Steps
1. Create an APPLY_JOBS goal (or custom goal requiring browser)
2. Wait for browser action step requiring approval
3. Click "Review & Approve"
   - **Expected**: Modal shows:
     - URL to be accessed
     - Fields to be filled (if any)
     - Warning about browser execution
4. Click "Approve"
   - **Expected**: Browser action executes

### Verify
- Preview shows correct URL
- Preview shows form fields (if applicable)
- Browser action executes after approval

## Test 3: Deny Step

### Steps
1. Create a goal with steps requiring approval
2. Click "Review & Approve" on a step
3. Click "Deny" instead of "Approve"
   - **Expected**:
     - Modal closes
     - Step is marked as denied
     - Event appears: "Step X denied by user"
     - Execution continues to next step (if possible)

### Verify
- Denial is logged in events
- Step does not execute
- Goal continues if other steps available

## Test 4: Bulk Approve

### Steps
1. Create a goal that generates multiple steps requiring approval
   - Example: Custom goal with multiple email sends
2. Wait for 2+ steps to be in "paused" state (awaiting approval)
3. Click "Bulk Approve" button (should appear if 2+ pending)
   - **Expected**:
     - All eligible steps are approved
     - Steps execute in sequence
     - Events show bulk approval

### Verify
- Bulk approve button appears when 2+ steps pending
- Caps are checked before bulk approval
- If cap would be exceeded, error message shown
- All approved steps execute

## Test 5: Instagram DM Human-in-Loop Mode

### Steps
1. Create a RUN_SOCIAL goal with Instagram DM step
   - Or create custom goal: "Send DMs to 5 Instagram users"
2. Wait for DM step to be prepared
   - **Expected**: Event appears: "DM prepared for @username"
3. In Execution Queue, click "Review & Approve" on DM step
   - **Expected**: Modal shows:
     - Recipient username
     - DM message content
     - Edit capability
4. Click "Approve"
   - **Expected**: 
     - Deep link generated: `instagram://direct-inbox?username=...`
     - Instructions shown: "Open Instagram and send the message"
5. After sending in Instagram, mark as sent (manual for now)
   - **Expected**: Step completes

### Verify
- DM preview shows correct recipient and message
- Deep link opens Instagram (if app installed)
- Web fallback link works
- Marking as sent completes the step

## Test 6: Reply Suggestion

### Steps
1. After sending a DM, receive a reply (simulate by pasting text)
2. Use reply suggestion feature
   - **Expected**: 
     - Suggestion generated based on reply content
     - Suggestions are contextually appropriate

### Verify
- Suggestions match reply intent (interested/not interested/more info)
- Suggestions are helpful and professional

## Test 7: Cap Enforcement in Bulk Approve

### Steps
1. Create goal that would exceed daily email cap
2. Try to bulk approve steps that would exceed cap
   - **Expected**: 
     - Error message: "Bulk approval would exceed daily email cap"
     - Approval is blocked
     - Upgrade CTA shown

### Verify
- Caps are enforced before bulk approval
- Clear error messages
- Upgrade path is clear

## Test 8: Edit Before Approve

### Steps
1. Create goal with email step requiring approval
2. Click "Review & Approve"
3. Edit email subject and body
4. Click "Approve"
   - **Expected**: 
     - Email sent with edited content
     - Original draft is not used

### Verify
- Edits are preserved
- Edited content is used in execution
- Original content is not sent

## Success Criteria

✅ All approval modals open correctly  
✅ Previews show accurate information  
✅ Edits are saved and used  
✅ Bulk approve works with safeguards  
✅ Instagram DM flow works end-to-end  
✅ Deny functionality works  
✅ Cap enforcement prevents over-approval  
✅ All events are logged correctly  

## Known Limitations

- Instagram DM marking as sent is manual (no API integration)
- Reply suggestions are keyword-based (can be enhanced with LLM)
- Bulk approve limited to 10 steps at once
- High-risk actions cannot be bulk approved
