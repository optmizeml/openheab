# Update Database with Stripe Price ID

## ✅ Your Price ID

```
price_1SpzKYR3pC3Nnd1UNWA4CqQ4
```

## Update Database

### Step 1: Open Supabase SQL Editor

1. Go to [Supabase Dashboard](https://supabase.com)
2. Select your project
3. Navigate to **SQL Editor** (left sidebar)
4. Click **"New query"**

### Step 2: Run Update Query

Copy and paste this SQL:

```sql
-- Update Pro plan with Stripe Price ID
UPDATE subscription_plans 
SET stripe_price_id = 'price_1SpzKYR3pC3Nnd1UNWA4CqQ4'
WHERE id = 'pro';

-- Verify the update
SELECT id, name, stripe_price_id 
FROM subscription_plans 
WHERE id = 'pro';
```

### Step 3: Verify Result

**Expected Output:**
```
id  | name | stripe_price_id
----|------|-----------------
pro | Pro  | price_1SpzKYR3pC3Nnd1UNWA4CqQ4
```

If you see `stripe_price_id = price_1SpzKYR3pC3Nnd1UNWA4CqQ4`, you're good! ✅

## Quick Verify (Alternative)

You can also use the verification file:

1. Open `verify-price-id.sql` in Supabase SQL Editor
2. Run the query
3. Should show: `status = '✅ Correct'`

## Files Created

- `update-price-id.sql` - SQL to update Price ID
- `verify-price-id.sql` - SQL to verify Price ID is set

## Next Steps

After updating the database:

1. ✅ **Verify**: Confirm Price ID is set correctly
2. ✅ **Configure Webhook**: Follow `STRIPE_QUICK_SETUP.md` → Step 4
3. ✅ **Test**: Test webhook and purchase flow
4. ✅ **Set Up Cron**: Configure reconciliation job

## Troubleshooting

**If update fails:**
- Check that `subscription_plans` table exists
- Verify row with `id = 'pro'` exists
- Check SQL syntax (no typos)

**If Price ID looks wrong:**
- Double-check you copied the full Price ID
- Verify in Stripe Dashboard → Products → Your product

---

**Ready?** Run the update query in Supabase SQL Editor!
