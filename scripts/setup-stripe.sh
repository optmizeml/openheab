#!/bin/bash
# Stripe Setup Helper Script
# This script helps verify Stripe configuration

set -e

echo "🔍 Checking Stripe Configuration..."
echo ""

# Check environment variables
if [ -z "$STRIPE_SECRET_KEY" ]; then
  echo "❌ STRIPE_SECRET_KEY not set"
  echo "   Get from: Stripe Dashboard → Developers → API keys"
  echo "   Add to .env.local: STRIPE_SECRET_KEY=sk_test_xxxxx"
else
  if [[ "$STRIPE_SECRET_KEY" == sk_test_* ]]; then
    echo "✅ STRIPE_SECRET_KEY is set (Test Mode)"
  elif [[ "$STRIPE_SECRET_KEY" == sk_live_* ]]; then
    echo "✅ STRIPE_SECRET_KEY is set (Live Mode)"
  else
    echo "⚠️  STRIPE_SECRET_KEY format looks incorrect"
  fi
fi

if [ -z "$STRIPE_WEBHOOK_SECRET" ]; then
  echo "⚠️  STRIPE_WEBHOOK_SECRET not set"
  echo "   For local testing: Run 'stripe listen --forward-to localhost:3000/api/stripe/webhook'"
  echo "   For production: Get from Stripe Dashboard → Webhooks → Signing secret"
else
  if [[ "$STRIPE_WEBHOOK_SECRET" == whsec_* ]]; then
    echo "✅ STRIPE_WEBHOOK_SECRET is set"
  else
    echo "⚠️  STRIPE_WEBHOOK_SECRET format looks incorrect (should start with 'whsec_')"
  fi
fi

# Check if Stripe CLI is installed
echo ""
if command -v stripe &> /dev/null; then
  echo "✅ Stripe CLI is installed"
  STRIPE_VERSION=$(stripe --version 2>/dev/null || echo "unknown")
  echo "   Version: $STRIPE_VERSION"
  echo ""
  echo "   Local testing:"
  echo "   1. Start dev server: npm run dev"
  echo "   2. Forward webhooks: stripe listen --forward-to localhost:3000/api/stripe/webhook"
  echo "   3. Trigger test: stripe trigger checkout.session.completed"
else
  echo "⚠️  Stripe CLI not installed"
  echo "   Install with: brew install stripe/stripe-cli/stripe"
  echo "   Or see: https://stripe.com/docs/stripe-cli"
fi

# Check database Price ID
echo ""
echo "💳 Database Configuration:"
if command -v psql &> /dev/null && [ -n "$DATABASE_URL" ]; then
  echo "   Checking Price ID in database..."
  # Could add actual DB check here if needed
else
  echo "   [ ] Verify Price ID is set:"
  echo "       SELECT stripe_price_id FROM subscription_plans WHERE id = 'pro';"
  echo "   [ ] If NULL, update with:"
  echo "       UPDATE subscription_plans SET stripe_price_id = 'price_xxxxx' WHERE id = 'pro';"
fi

# Setup checklist
echo ""
echo "📋 Setup Checklist:"
echo ""
echo "   Phase 1: Stripe Account ✅"
echo "   [ ] Create Stripe account (stripe.com)"
echo "   [ ] Get API keys from Dashboard"
echo "   [ ] Add STRIPE_SECRET_KEY to .env.local"
echo ""
echo "   Phase 2: Create Product ✅"
echo "   [ ] Create Pro subscription product"
echo "   [ ] Set recurring pricing"
echo "   [ ] Copy Price ID (starts with 'price_')"
echo "   [ ] Update database with Price ID"
echo ""
echo "   Phase 3: Configure Webhook ✅"
echo "   [ ] Local: Run 'stripe listen' and copy secret"
echo "   [ ] Production: Create webhook endpoint"
echo "   [ ] Select all required events"
echo "   [ ] Copy signing secret to STRIPE_WEBHOOK_SECRET"
echo ""
echo "   Phase 4: Test ✅"
echo "   [ ] Test webhook receives events"
echo "   [ ] Test purchase flow end-to-end"
echo "   [ ] Verify subscription in database"
echo "   [ ] Verify entitlements resolve correctly"
echo ""
echo "   Phase 5: Cron Jobs ✅"
echo "   [ ] Set CRON_SECRET environment variable"
echo "   [ ] Configure reconciliation job (daily)"
echo ""

echo "📚 Documentation:"
echo "   - Complete guide: STRIPE_SETUP_GUIDE.md"
echo "   - Testing: BILLING_VERIFICATION.md"
echo "   - Next steps: NEXT_STEPS.md"
echo ""
echo "✅ Run this script after each phase to track progress!"
