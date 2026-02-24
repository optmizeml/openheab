-- Update Pro plan with Stripe Price ID
-- Price ID: price_1SpzKYR3pC3Nnd1UNWA4CqQ4

UPDATE subscription_plans 
SET stripe_price_id = 'price_1SpzKYR3pC3Nnd1UNWA4CqQ4'
WHERE id = 'pro';

-- Verify the update
SELECT id, name, stripe_price_id 
FROM subscription_plans 
WHERE id = 'pro';

-- Should return:
-- id  | name | stripe_price_id
-- ----|------|-----------------
-- pro | Pro  | price_1SpzKYR3pC3Nnd1UNWA4CqQ4
