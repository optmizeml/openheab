# Start Dev Server & Test UI/UX

## Quick Start

### 1. Start Development Server

**In Terminal**:
```bash
cd "/Users/junior/loveable to cursor"
npm run dev
```

**Wait for**:
```
▲ Next.js 14.0.4
- Local:        http://localhost:3000
- Ready in Xs
```

### 2. Open Application

**In Browser**:
```
http://localhost:3000
```

---

## What to Test

### First Time Setup

1. **Sign Up / Login**
   - Navigate to: `http://localhost:3000/auth/login`
   - Sign up as new user or login if you have account
   - Complete onboarding if needed

2. **Navigate to Settings**
   - Go to: `http://localhost:3000/settings`
   - Find: Subscription section

### Test Subscription Flow

#### Test 1: View Current Plan

**What to Check**:
- ✅ Current plan displayed (should be "Free Plan")
- ✅ Plan limits shown (1 run/day, 10 actions/run, 3 sends/run)
- ✅ Runs today count displayed
- ✅ "Upgrade to Pro" button visible

#### Test 2: Upgrade to Pro

**Steps**:
1. Click "Upgrade to Pro" button
2. Should redirect to Stripe Checkout page
3. Use test card: `4242 4242 4242 4242`
   - Expiry: `12/34`
   - CVC: `123`
   - ZIP: `12345`
4. Complete checkout
5. Should redirect back to Settings with success

**What to Check**:
- ✅ Checkout page loads correctly
- ✅ Payment completes successfully
- ✅ Redirects back to settings
- ✅ Subscription section shows "Pro Plan"
- ✅ Status shows "Active" or "Trialing"
- ✅ Plan limits updated (unlimited runs, 25 actions, 10 sends)
- ✅ "Manage Billing" button appears

#### Test 3: Manage Billing

**Steps**:
1. Click "Manage Billing" button
2. Should redirect to Stripe Customer Portal
3. Test portal functions:
   - View subscription details
   - Update payment method
   - Cancel subscription (optional - test later)

**What to Check**:
- ✅ Portal loads correctly
- ✅ Subscription details displayed
- ✅ Can update payment method
- ✅ Returns to settings after closing portal

#### Test 4: Check Home Page

**Steps**:
1. Navigate to: `http://localhost:3000/home`
2. Check subscription info displayed

**What to Check**:
- ✅ Current plan shown (should be Pro if upgraded)
- ✅ Run count displayed
- ✅ Upgrade CTA hidden (if already Pro)

---

## Quick Test Checklist

**Before Testing**:
- [ ] Dev server running: `npm run dev`
- [ ] Server accessible: `http://localhost:3000`
- [ ] User account created/logged in

**Subscription Testing**:
- [ ] Settings page loads correctly
- [ ] Current plan displayed
- [ ] "Upgrade to Pro" button works
- [ ] Stripe checkout loads
- [ ] Test card purchase works
- [ ] Redirect back to settings works
- [ ] Pro plan displayed after upgrade
- [ ] "Manage Billing" button works
- [ ] Billing portal accessible

**Verify in Database** (Optional):
- [ ] Subscription created in `user_subscriptions` table
- [ ] Stripe customer ID set
- [ ] Stripe subscription ID set
- [ ] Status is 'active' or 'trialing'
- [ ] Plan ID is 'pro'

---

## Troubleshooting

### Server Won't Start

**Check**:
- Node.js installed: `node --version`
- Dependencies installed: `npm install`
- Port 3000 available: `lsof -i :3000`

### Checkout Doesn't Work

**Check**:
- `STRIPE_SECRET_KEY` set in `.env.local`
- Price ID set in database
- Check browser console for errors

### Webhook Not Processing

**Note**: For local testing, you need Stripe CLI running:
```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

But you can still test the UI/UX even if webhooks aren't processing locally!

---

## What You Can Test Without Webhooks

**These work without webhook listener**:
- ✅ Viewing subscription section
- ✅ Clicking "Upgrade to Pro"
- ✅ Stripe checkout page loading
- ✅ Completing checkout (payment processes)
- ✅ Redirect back to settings

**These need webhook** (test later):
- ⏳ Subscription automatically updating in database
- ⏳ Pro limits automatically activating

**Manual Workaround**:
- You can manually update subscription in database after purchase
- Or wait for production deployment to test full flow

---

**Ready?** Start your dev server and test the UI! 🚀
