# Phase 5 Audit: Monetization + Paywalls

## Current State

### ✅ Already Implemented

1. **Stripe Checkout** (`app/api/stripe/create-checkout-plan/route.ts`)
   - ✅ Creates checkout session for PRO/ELITE
   - ✅ Handles customer creation
   - ✅ Returns checkout URL

2. **Stripe Webhook** (`app/api/stripe/webhook/route.ts`)
   - ✅ Handles `checkout.session.completed`
   - ✅ Handles subscription events
   - ✅ Updates `user_plans` table
   - ✅ Calls `updateUserPlan()` to set tier and caps

3. **Plans System** (`lib/executeos/plans.ts`)
   - ✅ `getUserPlan()` - Gets user plan (defaults to FREE)
   - ✅ `canExecuteEmail()` - Checks email cap
   - ✅ `canExecuteAction()` - Checks execution cap
   - ✅ `updateUserPlan()` - Updates plan tier and caps
   - ✅ Caps: FREE (10/5), PRO (100/50), ELITE (1000/500)

4. **Execution Policy** (`lib/executeos/execution-policy.ts`)
   - ✅ Checks caps before execution
   - ✅ Emits `upgrade_required` event when cap hit
   - ✅ Pauses goal when cap exceeded

### ⏳ Missing / Needs Enhancement

1. **Upgrade CTA on Goal Page**
   - ⏳ Show upgrade card when `upgrade_required` event appears
   - ⏳ Button to start checkout
   - ⏳ Display current plan and caps

2. **Usage Ledger**
   - ⏳ Track emails sent, browser minutes, tasks executed
   - ⏳ Display on goal page or settings
   - ⏳ Show usage vs limits

3. **Pricing UI**
   - ⏳ Minimal pricing link on homepage
   - ⏳ Pricing page (optional but recommended)

4. **Auto-resume After Upgrade**
   - ⏳ When user upgrades, resume paused goals
   - ⏳ Clear `upgrade_required` events

5. **Cap Display**
   - ⏳ Show current usage vs cap on goal page
   - ⏳ Progress bar or indicator

## Implementation Plan

### Task 1: Upgrade CTA on Goal Page
- Detect `upgrade_required` events
- Show upgrade card with:
  - Current plan tier
  - Cap reached message
  - "Upgrade to PRO" or "Upgrade to ELITE" button
  - Link to checkout

### Task 2: Usage Ledger
- Create `usage_ledger` table (or use existing `daily_execution_counts`)
- Track:
  - Emails sent (per day)
  - Browser minutes (if tracked)
  - Tasks executed (per day)
- Display on goal page or settings

### Task 3: Pricing UI
- Add "Pricing" link to homepage (minimal)
- Optional: Create `/pricing` page with plan comparison

### Task 4: Auto-resume After Upgrade
- In webhook, after plan update:
  - Find paused goals with `upgrade_required` events
  - Resume them
  - Clear upgrade events

### Task 5: Cap Display
- Show usage on goal page:
  - "10/10 emails sent today"
  - Progress bar
  - Upgrade CTA when near limit

## Files to Create/Modify

### New Files
- `components/executeos/upgrade-cta.tsx` - Upgrade card component
- `components/executeos/usage-display.tsx` - Usage vs cap display
- `app/pricing/page.tsx` (optional) - Pricing page

### Modified Files
- `components/executeos/goal-execution-page.tsx` - Add upgrade CTA and usage display
- `app/api/stripe/webhook/route.ts` - Auto-resume paused goals after upgrade
- `app/page.tsx` - Add pricing link
- `lib/executeos/execution-policy.ts` - Verify cap enforcement (already done)

## Success Criteria

✅ Upgrade CTA appears when cap hit  
✅ Checkout flow works end-to-end  
✅ Webhook updates plan tier correctly  
✅ Usage ledger tracks emails/executions  
✅ Auto-resume after upgrade  
✅ Cap display shows usage vs limits  
✅ Pricing link on homepage  
