# Step 6: Set Up Cron Job

## Current Status

✅ **Step 1-5**: Complete
🔄 **Step 6**: Set Up Cron Job - **Next!**

---

## Reconciliation Cron Job

The reconciliation job syncs Stripe subscriptions with your local database to repair any mismatches.

### Endpoint

```
POST /api/cron/reconcile-subscriptions
```

### Authentication

**Header Required**:
```
Authorization: Bearer <CRON_SECRET>
```

---

## Setup Steps

### Step 1: Generate CRON_SECRET

**Generate a random secret**:
```bash
openssl rand -hex 32
```

**Example output**:
```
a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f2
```

**Copy this secret** - you'll need it next!

### Step 2: Add to Environment Variables

#### Local Development (.env.local)

Add to `.env.local`:
```bash
CRON_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f2
```

#### Production

Add to your hosting platform's environment variables:
- **Vercel**: Project Settings → Environment Variables
- **Railway**: Variables tab
- **Other**: Platform-specific environment variables

```bash
CRON_SECRET=a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8s9t0u1v2w3x4y5z6a7b8c9d0e1f2
```

### Step 3: Configure Cron Schedule

**Recommended Schedule**: Daily at 2 AM UTC

#### Option A: Vercel Cron

**Create `vercel.json`** (or update existing):
```json
{
  "crons": [
    {
      "path": "/api/cron/reconcile-subscriptions",
      "schedule": "0 2 * * *"
    }
  ]
}
```

**Note**: Vercel Cron requires Pro plan for production. For free tier, use external cron service.

#### Option B: External Cron Service

**Use services like**:
- **cron-job.org**: https://cron-job.org
- **EasyCron**: https://www.easycron.com
- **Cronitor**: https://cronitor.io

**Configuration**:
- **URL**: `https://digi-runner.com/api/cron/reconcile-subscriptions`
- **Method**: `POST`
- **Headers**: `Authorization: Bearer <CRON_SECRET>`
- **Schedule**: `0 2 * * *` (Daily at 2 AM UTC)

#### Option C: System Cron (Self-Hosted)

**Add to crontab**:
```bash
# Edit crontab
crontab -e

# Add line
0 2 * * * curl -X POST https://digi-runner.com/api/cron/reconcile-subscriptions -H "Authorization: Bearer $(cat /path/to/cron_secret.txt)"
```

---

## Test Cron Job Manually

### Test Locally

**In Terminal**:
```bash
# Set CRON_SECRET
export CRON_SECRET=your-cron-secret-here

# Test endpoint
curl -X POST http://localhost:3000/api/cron/reconcile-subscriptions \
  -H "Authorization: Bearer $CRON_SECRET"
```

**Expected Response**:
```json
{
  "success": true,
  "reconciled": 5,
  "errors": 0
}
```

### Test Production

**In Terminal**:
```bash
# Set CRON_SECRET
export CRON_SECRET=your-production-cron-secret

# Test endpoint
curl -X POST https://digi-runner.com/api/cron/reconcile-subscriptions \
  -H "Authorization: Bearer $CRON_SECRET"
```

**Verify**:
- Returns success
- Checks `stripe_events` table for reconciliation activity
- Checks logs for any errors

---

## What Reconciliation Does

The reconciliation job:

1. **Fetches all active subscriptions** from Stripe
2. **Compares with local database**:
   - Finds mismatches in status
   - Finds missing subscriptions
   - Finds subscriptions with wrong plan_id
3. **Repairs mismatches**:
   - Updates status from Stripe
   - Updates plan_id based on Stripe price
   - Updates period_end dates
   - Creates missing subscriptions

---

## Monitor Reconciliation

### Check Reconciliation Runs

**In Database**:
```sql
-- Check recent reconciliation activity
SELECT 
  event_type,
  processed,
  created_at
FROM stripe_events
WHERE event_type LIKE '%reconcile%'
ORDER BY created_at DESC
LIMIT 10;
```

### Check for Mismatches

**Find subscriptions that need reconciliation**:
```sql
SELECT 
  us.user_id,
  us.status,
  us.plan_id,
  us.stripe_subscription_id
FROM user_subscriptions us
WHERE us.stripe_subscription_id IS NOT NULL
  AND us.status NOT IN ('active', 'trialing', 'canceled', 'past_due', 'unpaid');
```

### Check Reconciliation Logs

**Check application logs** for reconciliation runs:
- Look for "Starting subscription reconciliation..."
- Look for "Reconciled subscription for user..."
- Check for any errors

---

## Verification Checklist

- [ ] CRON_SECRET generated
- [ ] CRON_SECRET added to `.env.local` (for testing)
- [ ] CRON_SECRET added to production environment
- [ ] Cron job configured (Vercel, external service, or system cron)
- [ ] Manual test successful (returns success)
- [ ] Cron job runs on schedule
- [ ] Reconciliation updates subscriptions correctly
- [ ] Monitoring set up for reconciliation runs

---

## Troubleshooting

### Cron Job Returns 401

**Check**:
- CRON_SECRET is set correctly
- Authorization header format: `Bearer <secret>`
- No extra spaces in secret

### Cron Job Not Running

**Check**:
- Cron schedule is correct
- Endpoint URL is accessible
- CRON_SECRET is set in environment

### Reconciliation Not Working

**Check**:
- Stripe API key is valid
- Database connection is working
- Check error logs
- Verify webhook endpoint is accessible

---

## Next Steps

After cron job is set up:

1. ✅ **Step 7**: Complete verification
2. ✅ **Production**: Deploy and monitor
3. ✅ **Monitor**: Check reconciliation runs daily

---

**Ready?** Generate CRON_SECRET and configure your cron job!
