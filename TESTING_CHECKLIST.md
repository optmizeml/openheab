# Universal Execution System - Testing Checklist

## ✅ Migration Status
- [x] Migration `013_universal_execution.sql` applied
- [x] All verification checks passing
- [x] Database schema updated

## 🧪 Test Fixed Goals

### Test 1: GET_CLIENTS

- [ ] Visit http://localhost:3000
- [ ] Sign in (or create account)
- [ ] Click "Get Me Clients"
- [ ] Fill form:
  - Offer: "Test service"
  - Ideal Customer: "Small businesses"
  - Leads: `test@example.com`
- [ ] Click "Start Goal"
- [ ] **Verify Timeline Shows:**
  - [ ] `intent_received` event (within 1 second)
  - [ ] `plan_generated` event (within 5 seconds)
  - [ ] `plan_step_started` events
  - [ ] `plan_step_completed` events
  - [ ] Legacy pipeline events (backward compatibility)
- [ ] **Verify Metrics:**
  - [ ] Metrics card visible
  - [ ] Counters updating in real-time

### Test 2: APPLY_JOBS

- [ ] Click "Apply Everywhere"
- [ ] Fill form with job details
- [ ] Click "Start Goal"
- [ ] Verify planning events appear
- [ ] Verify execution steps show in timeline

### Test 3: RUN_SOCIAL

- [ ] Click "Run My Social"
- [ ] Fill form with social media details
- [ ] Click "Start Goal"
- [ ] Verify planning events appear
- [ ] Verify execution steps show in timeline

## 🎯 Test Custom Goals

### Prerequisite
- [ ] Complete at least ONE fixed goal (status = "completed")

### Test Custom Goal

- [ ] Go to homepage
- [ ] Verify "Do This For Me" button is visible
- [ ] Click "Do This For Me"
- [ ] Enter intent: "Launch a Shopify store and get my first 10 sales"
- [ ] Set Speed: Normal
- [ ] Set Risk Tolerance: Medium
- [ ] Click "Start Goal"
- [ ] **Verify Timeline Shows:**
  - [ ] `intent_received` (your custom text)
  - [ ] `plan_generated` (LLM-generated plan)
  - [ ] `plan_step_started` events
  - [ ] `plan_step_completed` or `plan_step_simulated` events
  - [ ] Steps clearly marked as simulated vs executed
  - [ ] `integration_required` events (if integrations missing)
  - [ ] `execution_completed` event

## 🔍 What to Look For

### Planning Phase
- ✅ Intent captured correctly
- ✅ Plan generated with multiple steps
- ✅ Steps have clear descriptions
- ✅ Dependencies shown correctly

### Execution Phase
- ✅ Steps execute in order
- ✅ Simulated steps marked with "(simulated)" badge
- ✅ Executed steps show real results
- ✅ Integration requirements show "Connect [Integration]" CTAs
- ✅ Metrics update in real-time

### UI/UX
- ✅ Timeline is readable
- ✅ Event icons are correct
- ✅ Badges show correct colors
- ✅ Metrics card displays properly
- ✅ No console errors
- ✅ No infinite loading

## 🐛 Troubleshooting

### If planning events don't appear:
- Check browser console for errors
- Verify OpenAI API key is set
- Check server logs for planner errors

### If custom goals not accessible:
- Complete a fixed goal first
- Refresh homepage
- Check user subscription status

### If timeline is empty:
- Check goal status is "running"
- Verify polling is active (Network tab)
- Check for JavaScript errors

## ✅ Success Criteria

- [x] Migration complete
- [ ] Fixed goals work as before
- [ ] Planning events appear for all goals
- [ ] Custom goals accessible after first goal
- [ ] LLM generates plans for custom goals
- [ ] Simulated steps clearly marked
- [ ] Integration requirements show CTAs
- [ ] Timeline shows full execution history
- [ ] No errors in console
- [ ] Build passes

## 📝 Notes

Document any issues you find:
- [ ] Issue: ________________
- [ ] Issue: ________________
- [ ] Issue: ________________

---

**Ready to test!** Start with fixed goals, then try custom goals. The system should feel alive within 5 seconds of starting any goal.
