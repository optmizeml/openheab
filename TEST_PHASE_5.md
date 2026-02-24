# Phase 5 Testing Guide: Monetization + Paywalls

## Overview
Phase 5 implements complete monetization with Stripe checkout, webhooks, cap enforcement, upgrade CTAs, usage tracking, and auto-resume after upgrade.

## Prerequisites
- Phase 1-4 completed
- Stripe account configured
- Environment variables set:
  - `STRIPE_SECRET_KEY`
  - `STRIPE_WEBHOOK_SECRET`
  - `STRIPE_PRO_PRICE_ID`
  - `STRIPE_ELITE_PRICE_ID`
- Test Stripe products created (PRO and ELITE)

## Test 1: Usage Display

### Steps
1. Create a GET_CLIENTS goal
2. Navigate to goal page
3. **Expected**: See "Daily Usage" card showing:
   - Current plan tier (FREE/PRO/ELITE)
   - Email usage: X/Y (with progress bar)
   - Execution usage: X/Y (with progress bar)
   - Progress bars turn amber at 80%, red at 100%

### Verify
- Usage display appears on goal page
- Progress bars update in real-time
- Colors change based on usage percentage
- Plan tier is displayed correctly

## Test 2: Cap Enforcement

### Steps
1. Create a FREE plan user (or use existing)
2. Create a GET_CLIENTS goal
3. Send 10 emails (FREE cap)
4. Try to send 11th email
   - **Expected**: 
     - Goal pauses
     - `upgrade_required` event emitted
     - Upgrade CTA appears on goal page
     - Cap exceeded message shown

### Verify
- FREE users cannot exceed 10 emails/day
- FREE users cannot exceed 5 executions/day
- PRO users can send 100 emails/day
- ELITE users can send 1000 emails/day
- Execution policy enforces caps correctly

## Test 3: Upgrade CTA

### Steps
1. Hit email cap (send 10 emails as FREE user)
2. Navigate to goal page
3. **Expected**: See upgrade card with:
   - "Upgrade to continue" message
   - Cap reached details (e.g., "Daily email cap reached (10/10)")
   - "Upgrade to PRO" button
   - "Upgrade to ELITE" button
4. Click "Upgrade to PRO"
   - **Expected**: Redirected to Stripe checkout

### Verify
- Upgrade CTA appears when cap hit
- Buttons redirect to Stripe checkout
- Checkout session created successfully
- Metadata includes userId and planTier

## Test 4: Stripe Checkout Flow

### Steps
1. Click "Upgrade to PRO" on goal page
2. Complete Stripe checkout (use test card: 4242 4242 4242 4242)
3. After successful payment:
   - **Expected**: 
     - Redirected to homepage with `?upgraded=pro`
     - Webhook processes subscription
     - User plan updated to PRO
     - Caps increased to 100/50

### Verify
- Checkout session created
- Payment processed successfully
- Webhook receives `checkout.session.completed` event
- `user_plans` table updated
- Caps increased immediately

## Test 5: Auto-Resume After Upgrade

### Steps
1. Create a goal and hit cap (pauses with upgrade_required)
2. Upgrade to PRO via Stripe checkout
3. After webhook processes:
   - **Expected**: 
     - Paused goal automatically resumes
     - `execution_resumed` event emitted
     - Goal status changes to 'running'
     - Execution continues

### Verify
- Paused goals resume after upgrade
- Events logged correctly
- Goal execution continues
- No manual intervention needed

## Test 6: Webhook Event Processing

### Steps
1. Complete a Stripe checkout
2. Check webhook logs (Stripe Dashboard → Webhooks)
3. **Expected**: 
   - `checkout.session.completed` event received
   - `customer.subscription.created` event received
   - Events processed successfully
   - User plan updated

### Verify
- Webhook signature verified
- Events stored in `stripe_events` table
- Idempotency handled (duplicate events ignored)
- Plan tier updated correctly

## Test 7: Usage Tracking

### Steps
1. Create a goal and send emails
2. Check usage display on goal page
3. **Expected**: 
   - Email count increments after each send
   - Execution count increments after each action
   - Usage persists across page refreshes
   - Daily reset at midnight

### Verify
- `daily_execution_counts` table updated
- Email count tracked correctly
- Execution count tracked correctly
- Daily reset works

## Test 8: Multiple Plan Tiers

### Steps
1. Test FREE plan caps (10/5)
2. Upgrade to PRO, test caps (100/50)
3. Upgrade to ELITE, test caps (1000/500)
   - **Expected**: 
     - Each tier has correct caps
     - Caps enforced correctly
     - Upgrade increases limits

### Verify
- FREE: 10 emails, 5 executions
- PRO: 100 emails, 50 executions
- ELITE: 1000 emails, 500 executions
- Caps enforced server-side

## Test 9: Pricing Link

### Steps
1. Navigate to homepage
2. **Expected**: See "Pricing" link in header
3. Click link
   - **Expected**: Navigate to pricing page (or show pricing modal)

### Verify
- Pricing link visible on homepage
- Link works correctly
- Pricing information displayed

## Test 10: Subscription Management

### Steps
1. Upgrade to PRO
2. Navigate to settings
3. **Expected**: See:
   - Current plan (PRO)
   - "Manage Billing" button
   - Subscription details
4. Click "Manage Billing"
   - **Expected**: Redirected to Stripe Customer Portal

### Verify
- Subscription details displayed
- Billing portal accessible
- Can cancel/modify subscription
- Webhook handles cancellation

## Success Criteria

✅ Usage display shows current usage vs caps  
✅ Caps enforced server-side  
✅ Upgrade CTA appears when cap hit  
✅ Stripe checkout works end-to-end  
✅ Webhook updates plan tier correctly  
✅ Auto-resume after upgrade works  
✅ Usage tracking accurate  
✅ Multiple plan tiers work correctly  
✅ Pricing link on homepage  
✅ Subscription management works  

## Known Limitations

- Usage display refreshes every 30 seconds (can be improved with SSE)
- Browser minutes not yet tracked (future enhancement)
- Pricing page is minimal (can be enhanced)

## Setup Instructions

1. **Configure Stripe**:
   - Create PRO and ELITE products
   - Get price IDs
   - Set up webhook endpoint
   - Get webhook secret

2. **Set environment variables**:
   ```bash
   STRIPE_SECRET_KEY=sk_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   STRIPE_PRO_PRICE_ID=price_...
   STRIPE_ELITE_PRICE_ID=price_...
   ```

3. **Test checkout**:
   - Use test card: 4242 4242 4242 4242
   - Any future expiry date
   - Any CVC

4. **Monitor webhooks**:
   - Check Stripe Dashboard → Webhooks
   - Verify events are received
   - Check logs for processing errors
