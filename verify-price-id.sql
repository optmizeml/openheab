-- Verify Price ID is set correctly

SELECT 
  id,
  name,
  stripe_price_id,
  CASE 
    WHEN stripe_price_id = 'price_1SpzKYR3pC3Nnd1UNWA4CqQ4' THEN '✅ Correct'
    WHEN stripe_price_id IS NULL THEN '❌ Not set'
    ELSE '⚠️ Different Price ID'
  END AS status
FROM subscription_plans
WHERE id = 'pro';
