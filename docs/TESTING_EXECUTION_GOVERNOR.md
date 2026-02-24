# Testing Execution Governor Enhancements

## Server Status

✅ **Server is running** on http://localhost:3000
✅ **Health check**: All systems operational
✅ **Latest code**: Changes should be hot-reloaded (Next.js dev mode)

## Testing Checklist

### 1. CapabilityRunner Integration

**Test Fixed Goal Execution:**
1. Go to `/app` (main chat interface)
2. Create a goal that uses fixed goal pipelines (e.g., "Get clients via email")
3. Verify:
   - ✅ Content requests (write, draft) → Fast content, no execution UI
   - ✅ Execution requests → Governor checks before execution
   - ✅ Missing inputs → Clarification, no execution
   - ✅ Browser actions → Always require approval

**Test via API:**
```bash
# Test fixed goal pipeline
curl -X POST http://localhost:3000/api/goals/execute \
  -H "Content-Type: application/json" \
  -d '{
    "goalType": "GET_CLIENTS",
    "input": {
      "channel": "email",
      "offer": "my service"
    }
  }'
```

### 2. Bulk Approve Route

**Test Bulk Approval:**
1. Create a goal with multiple steps requiring approval
2. Try to bulk approve steps
3. Verify:
   - ✅ Steps with missing inputs → Blocked by Governor
   - ✅ Steps with complete inputs → Approved successfully
   - ✅ Error message shows which steps are blocked

**Test via API:**
```bash
# Test bulk approve (requires auth)
curl -X POST http://localhost:3000/api/goals/{goalId}/bulk-approve \
  -H "Content-Type: application/json" \
  -H "Cookie: [your-auth-cookie]" \
  -d '{
    "stepIds": ["step1", "step2"]
  }'
```

### 3. Commands API Route

**Test Command Execution:**
1. Send a command via `/api/commands/execute`
2. Verify:
   - ✅ Email commands → Checked by Governor
   - ✅ Calendar commands → Checked by Governor
   - ✅ Commands without explicit intent → Blocked
   - ✅ Commands with missing inputs → Blocked

**Test via API:**
```bash
# Test email command
curl -X POST http://localhost:3000/api/commands/execute \
  -H "Content-Type: application/json" \
  -H "Cookie: [your-auth-cookie]" \
  -d '{
    "command": "reply to all unread emails"
  }'
```

### 4. Main Execution Path (Already Tested)

**Test Content vs Execution:**
1. Go to `/demo` or `/app`
2. Test content request: "write me a sales script"
   - ✅ Should show content immediately
   - ✅ No execution drawer
   - ✅ No "sending emails" mentions
3. Test execution request: "send email to john@example.com subject:Test body:Hello"
   - ✅ Should show execution drawer
   - ✅ Should show preview
   - ✅ Should require approval if needed

## Quick Test Scenarios

### Scenario 1: Content Request (Should NOT Execute)
```
Input: "make me a sales script for cold outreach"
Expected:
- ✅ Fast content in chat
- ✅ No execution drawer
- ✅ No execution steps
- ✅ Governor blocks any execution attempts
```

### Scenario 2: Execution Request (Should Execute with Approval)
```
Input: "send email to john@example.com subject:Meeting body:Hi John"
Expected:
- ✅ Execution drawer opens
- ✅ Preview shown
- ✅ Governor approves (all inputs present)
- ✅ Requires approval (browser actions always do)
```

### Scenario 3: Execution Request (Missing Inputs)
```
Input: "send email to john@example.com"
Expected:
- ✅ Clarification in chat
- ✅ No execution drawer
- ✅ Governor blocks (missing subject/body)
- ✅ Shows missing inputs list
```

### Scenario 4: Bulk Approve (Mixed Steps)
```
Steps: [step1 (complete), step2 (missing inputs)]
Expected:
- ✅ Governor checks all steps
- ✅ Blocks bulk approval
- ✅ Returns error with blocked steps list
```

## Monitoring

**Check Server Logs:**
- Watch for "Execution blocked by Governor" messages
- Watch for "Execution approved by Governor" messages
- Check for any errors in Governor evaluation

**Check Browser Console:**
- Look for execution drawer opening/closing
- Check for Governor decision in event data
- Verify no unintended execution attempts

## Expected Behavior

### ✅ Should Happen
- Content requests → Fast content, no execution
- Execution requests with all inputs → Preview, approval if needed
- Execution requests with missing inputs → Clarification
- Browser actions → Always require approval
- Bulk approve → Checks Governor before approving

### ❌ Should NOT Happen
- Content requests triggering execution
- Execution without explicit intent
- Execution without required inputs
- Execution without Governor check
- Bulk approval of blocked steps

## Troubleshooting

**If server not responding:**
```bash
# Restart dev server
npm run dev
```

**If changes not reflected:**
- Check browser console for errors
- Hard refresh (Cmd+Shift+R / Ctrl+Shift+R)
- Check server logs for compilation errors

**If Governor not blocking:**
- Check server logs for Governor evaluation
- Verify `isSideEffectCapability()` is working
- Check event data for `governorDecision`

## Test URLs

- **Home**: http://localhost:3000
- **Demo**: http://localhost:3000/demo
- **App**: http://localhost:3000/app
- **Health**: http://localhost:3000/api/healthz

## Next Steps

After testing, verify:
1. ✅ All content requests work without execution
2. ✅ All execution requests go through Governor
3. ✅ All approval flows work correctly
4. ✅ All error messages are clear
5. ✅ No unintended execution occurs
