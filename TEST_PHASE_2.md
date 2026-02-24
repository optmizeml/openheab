# Phase 2 Testing Guide: Real Execution Primitives

## Prerequisites

1. Run migrations:
   - `supabase/migrations/017_phase1_plan_step_created.sql`
   - `supabase/migrations/018_follow_ups.sql`
2. Ensure Gmail OAuth is connected
3. For browser testing: ELITE plan required + Playwright installed (`npm install playwright`)

## Test 1: Email Deliverability Safeguards

**Goal**: Verify spam word checking, warm-up pacing, and bounce handling work correctly.

### A) Spam Word Check

**Steps**:
1. Create a GET_CLIENTS goal
2. Use leads with email content containing spam words (e.g., "FREE", "GUARANTEE", "ACT NOW")
3. Start the goal and monitor events

**Expected Result**:
- Emails with spam words are flagged
- `warning` event emitted with spam score and triggers
- Email is skipped (not sent)
- Suggestions provided in event data

**Pass Criteria**:
✅ Spam emails are detected
✅ Warning events are emitted
✅ Spam emails are not sent
✅ Suggestions are provided

### B) Warm-Up Pacing

**Steps**:
1. Create a new user account (or use account created < 7 days ago)
2. Create a GET_CLIENTS goal with many leads
3. Start the goal

**Expected Result**:
- For new accounts (< 7 days): Max 5 emails/day
- For accounts 8-14 days: Max 10 emails/day
- For accounts 15-30 days: Max 20 emails/day
- For accounts 31+ days: Normal cap (50/day)
- Delays between emails respect warm-up pacing

**Pass Criteria**:
✅ Warm-up limits are enforced
✅ Delays are adjusted based on account age
✅ Events show warm-up information

### C) Bounce Handling

**Steps**:
1. Send email to invalid email address (if possible)
2. Or simulate bounce error in Gmail API response
3. Check lead status and events

**Expected Result**:
- Hard bounces: Lead marked as `ignored`
- Soft bounces: Lead remains `new` (can retry)
- Bounce events are emitted
- `sent_emails` record updated with bounce status

**Pass Criteria**:
✅ Bounces are detected
✅ Lead status updated correctly
✅ Events emitted for bounces

---

## Test 2: Enhanced Follow-Up Sequencing

**Goal**: Verify automated follow-ups are sent at correct intervals.

### Steps:
1. Create a GET_CLIENTS goal and send initial emails
2. Wait 3+ days (or manually adjust `sent_at` in database)
3. Run reply polling cron job: `POST /api/cron/poll-replies`
4. Check for follow-up emails sent

**Expected Result**:
- Day 3: Soft follow-up sent ("Did you see my email?")
- Day 7: Value-add follow-up sent (if no reply)
- Day 14: Final follow-up sent (if no reply)
- Max 3 follow-ups per lead
- No follow-ups if lead already replied
- Events emitted for each follow-up

**Pass Criteria**:
✅ Follow-ups sent at correct intervals
✅ Max 3 follow-ups enforced
✅ No follow-ups for replied leads
✅ Events emitted for follow-ups
✅ `follow_up_count` updated in database

---

## Test 3: Browser Operator (Playwright)

**Goal**: Verify browser automation works with screenshots and event logging.

### Prerequisites:
- ELITE plan required
- Playwright installed: `npm install playwright && npx playwright install chromium`

### Steps:
1. Create an APPLY_JOBS goal (or custom goal requiring browser)
2. Ensure step requires `browser.fillForm` or `browser.submit`
3. Approve the browser action (if required)
4. Monitor execution

**Expected Result**:
- Browser launches (headless)
- Form fields are filled
- Form is submitted
- Screenshot is captured
- Events are emitted for each action:
  - `plan_step_started`
  - `info` events for each field fill
  - `result` event for submission
  - `plan_step_completed`
- Screenshot stored (if table exists)

**Pass Criteria**:
✅ Browser actions execute successfully
✅ Screenshots are captured
✅ Events are emitted for all actions
✅ Form submission works
✅ Error handling works (screenshot on error)

### Test with Approval Gate:
1. Create goal with high-risk browser action (submit)
2. Verify action requires approval
3. Check Execution Queue shows "Approve" button
4. Approve action
5. Verify execution proceeds

**Pass Criteria**:
✅ High-risk actions require approval
✅ Approval UI works
✅ Execution proceeds after approval

---

## Quick Smoke Test (5 Minutes)

1. **Test Email Safeguards** (2 min):
   - Create GET_CLIENTS goal with spammy content
   - Verify spam check works
   - Check warm-up pacing for new account

2. **Test Follow-Ups** (2 min):
   - Check follow-up sequence is generated
   - Verify follow-up logic (no reply = follow-up eligible)

3. **Test Browser** (1 min):
   - Verify browser execution requires ELITE plan
   - Check Playwright availability check works

### Pass Criteria:
✅ All safeguards work
✅ Follow-up logic is correct
✅ Browser operator checks work

---

## Known Issues / Edge Cases

- Screenshot storage table (`execution_screenshots`) may not exist - that's ok, it's optional
- Playwright must be installed for browser execution to work
- Follow-ups are processed during reply polling cron job
- Warm-up pacing is based on account creation date (may need to adjust for testing)

## Reporting Issues

If any test fails:
1. Check browser console for errors
2. Check server logs for errors
3. Verify migrations were applied
4. Verify Gmail OAuth is connected
5. Verify Playwright is installed (for browser tests)
