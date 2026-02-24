#!/bin/bash

# Phase 5 Test Script
# Tests monetization, paywalls, and upgrade flow

echo "=== Phase 5 Testing: Monetization + Paywalls ==="
echo ""

echo "1. Create FREE user and test cap enforcement:"
echo "   - Sign up as new user (defaults to FREE)"
echo "   - Create GET_CLIENTS goal"
echo "   - Send 10 emails (FREE cap)"
echo "   - Verify: Goal pauses, upgrade CTA appears"
echo ""

echo "2. Test usage display:"
echo "   - Navigate to goal page"
echo "   - Verify: Usage card shows '10/10 emails'"
echo "   - Verify: Progress bar is red (100%)"
echo "   - Verify: Plan tier shows 'FREE'"
echo ""

echo "3. Test upgrade flow:"
echo "   - Click 'Upgrade to PRO' button"
echo "   - Complete Stripe checkout (test card: 4242 4242 4242 4242)"
echo "   - Verify: Redirected to homepage with ?upgraded=pro"
echo "   - Verify: Webhook processes subscription"
echo "   - Verify: Plan tier updated to PRO"
echo "   - Verify: Caps increased to 100/50"
echo ""

echo "4. Test auto-resume:"
echo "   - Navigate back to paused goal"
echo "   - Verify: Goal status is 'running'"
echo "   - Verify: execution_resumed event emitted"
echo "   - Verify: Execution continues"
echo ""

echo "5. Test usage after upgrade:"
echo "   - Check usage display"
echo "   - Verify: Plan tier shows 'PRO'"
echo "   - Verify: Caps show 100/50"
echo "   - Send more emails (should work now)"
echo ""

echo "6. Test multiple plan tiers:"
echo "   - FREE: 10 emails, 5 executions"
echo "   - PRO: 100 emails, 50 executions"
echo "   - ELITE: 1000 emails, 500 executions"
echo ""

echo "✅ Test script complete. Follow manual steps above."
echo ""
echo "Note: Requires Stripe test mode configured with:"
echo "  - STRIPE_SECRET_KEY"
echo "  - STRIPE_WEBHOOK_SECRET"
echo "  - STRIPE_PRO_PRICE_ID"
echo "  - STRIPE_ELITE_PRICE_ID"
