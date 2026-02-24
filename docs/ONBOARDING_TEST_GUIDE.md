# Onboarding Flow Test Guide

## Overview

Test the "Holy Sh*t" onboarding flow that:
- Asks maximum 2 questions
- Immediately produces a real win
- Shows receipt + time saved
- Invites share + referral

## Test Steps

### 1. Start Dev Server
```bash
npm run dev
```

### 2. Navigate to Onboarding
Open: `http://localhost:3000/onboarding`

### 3. Complete Flow

**Step 1: Identity Setup (if needed)**
- Enter name (optional)
- Select domain (sales, marketing, founder, student, general)
- Submit

**Step 2: Guaranteed Win Task**
- System automatically picks a task based on your domain
- Task executes (demo mode - no real execution)
- Receipt is generated

**Step 3: Receipt & Referral**
- View receipt with time saved
- See referral code
- Option to share

### 4. Verify Receipt Generation

Check that:
- ✅ Receipt ID is generated
- ✅ Shareable URL exists
- ✅ Time saved is calculated
- ✅ "How it worked" summary is shown
- ✅ Referral code is generated

### 5. Test Status Mechanics

Navigate to profile/settings and verify:
- ✅ Operating level is displayed
- ✅ Streak is tracked
- ✅ "Handled while away" moments are shown

### 6. Test Referral Flow

1. Copy referral code
2. Share with test user
3. Verify referral tracking
4. Check rewards are applied

## Expected Behavior

### Onboarding Questions
- Maximum 2 questions
- Only essential information
- Quick to complete

### Guaranteed Win Task
- Domain-specific task
- Completes successfully
- Produces tangible output

### Receipt
- Shows time saved
- Includes "how it worked"
- Shareable URL
- Public proof page (optional)

### Referral
- Unique code generated
- Tracked in database
- Rewards configured

## Troubleshooting

### Issue: Onboarding doesn't start
- Check user is authenticated
- Verify identity profile exists
- Check database connection

### Issue: Task doesn't complete
- Check OpenAI API key
- Verify execution mode (should be demo for onboarding)
- Check logs for errors

### Issue: Receipt not generated
- Verify `outcome_receipts` table exists
- Check Supabase connection
- Review error logs

### Issue: Referral code not generated
- Verify `referrals` table exists
- Check user ID is valid
- Review database permissions

## Success Criteria

✅ User completes onboarding in < 2 minutes
✅ Receipt is generated and shareable
✅ Referral code is created
✅ Status mechanics are visible
✅ No errors in console or Sentry
