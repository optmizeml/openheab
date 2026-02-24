# Deliverables System - Quick Start

## ✅ Implementation Complete

The Guaranteed Value Mode is now implemented. Every goal produces tangible deliverables, even when integrations are missing.

## Step 1: Run Migration

1. **Open Supabase Dashboard → SQL Editor**
2. **Copy migration SQL:**
   - Open: `supabase/migrations/014_deliverables.sql`
   - Copy all contents
3. **Paste and run** in SQL Editor
4. **Expected:** "Success. No rows returned"

## Step 2: Verify Migration

Run verification script:
- Open: `scripts/verify-deliverables.sql`
- Copy and run in SQL Editor
- **All checks should show ✅**

## Step 3: Test Deliverables

### Test GET_CLIENTS Goal

1. Visit http://localhost:3000
2. Click "Get Me Clients"
3. Fill form:
   - Offer: "Test service"
   - Ideal Customer: "Small businesses"
   - Leads: `test@example.com,John Doe,Acme Corp`
4. Click "Start Goal"
5. **Check Deliverables Panel:**
   - Should appear within 5 seconds
   - Should show 5 deliverables:
     - ✅ Outreach Campaign Plan
     - ✅ Lead List
     - ✅ Email Outreach Templates
     - ✅ Follow-Up Sequence
     - ✅ Next Actions

### Test APPLY_JOBS Goal

1. Click "Apply Everywhere"
2. Fill form and start
3. **Check Deliverables:**
   - ✅ Job Application Plan
   - ✅ Job Opportunities List
   - ✅ Tailored Resume Bullets
   - ✅ Cover Letter Template
   - ✅ Next Actions

### Test RUN_SOCIAL Goal

1. Click "Run My Social"
2. Fill form and start
3. **Check Deliverables:**
   - ✅ Social Media Content Plan
   - ✅ 30 Post Ideas
   - ✅ 7 Ready-to-Post Scripts
   - ✅ Posting Schedule
   - ✅ Next Actions

### Test Custom Goal

1. Complete a fixed goal first (to unlock custom goals)
2. Click "Do This For Me"
3. Enter intent: "Launch a Shopify store"
4. **Check Deliverables:**
   - ✅ Execution Plan
   - ✅ Initial Drafts
   - ✅ Next Actions

## Step 4: Test Deliverable Actions

### Copy Deliverable

1. Click **Copy** button on any deliverable
2. Content should be copied to clipboard
3. Paste in a text editor to verify

### Download Deliverable

1. Click **Download** button
2. File should download as `.txt`
3. Open file to verify content

### Mark Done

1. Click checkmark (✓) button
2. Deliverable status updates to "completed"
3. Checkmark icon appears next to title

## What to Expect

### Timeline Events

You should see in the timeline:
- `plan_generated` event
- `deliverable_created` event (with count)
- Execution events continue as normal

### Deliverables Panel

- **Location:** Between Metrics and Timeline on `/goals/[id]`
- **Auto-refresh:** Updates every 3 seconds
- **Color-coded:** Each type has its own color
- **Icons:** Visual indicators for each type

### Deliverable Content

**Plan:**
- Structured JSON with objective, strategy, steps, outcomes

**Templates:**
- Full email templates with subject + body
- Ready to customize and use

**Lists:**
- Formatted lists (leads, jobs, ideas)
- Copy-friendly format

**Scripts:**
- Step-by-step sequences
- Ready-to-use content

## Troubleshooting

### Deliverables Not Appearing

**Check:**
1. Migration ran successfully
2. Goal status is 'running'
3. Browser console for errors
4. Network tab for API calls

**Fix:**
- Re-run migration if needed
- Check server logs for deliverable generation errors
- Verify OpenAI API key is set (for LLM-generated content)

### Copy/Download Not Working

**Check:**
1. Browser permissions for clipboard
2. Content format in deliverable
3. Browser console for errors

**Fix:**
- Grant clipboard permissions
- Check `formatDeliverableContent()` function
- Try different browser

### Migration Errors

**If you see "already exists" errors:**
- ✅ This is fine - migration uses `IF NOT EXISTS`
- Continue to next step

**If you see constraint errors:**
- The migration drops constraints first
- This is expected behavior

## Success Criteria

✅ Migration runs without errors  
✅ Verification script shows all ✅  
✅ Deliverables appear within 5 seconds  
✅ All 5 deliverables show for fixed goals  
✅ Copy button works  
✅ Download button works  
✅ Mark Done updates status  
✅ Timeline shows `deliverable_created` event  
✅ Build passes  

## Next Steps After Testing

1. **Monitor Production:**
   - Track deliverable generation success rate
   - Monitor user engagement (Copy/Download usage)
   - Collect feedback on deliverable quality

2. **Enhance Deliverables:**
   - Add more deliverable types
   - Improve content quality
   - Add rich formatting options

3. **Analytics:**
   - Track which deliverables are most used
   - Measure time-to-value (deliverables created)
   - Monitor completion rates

---

**The system now guarantees value for every goal!** 🎉
