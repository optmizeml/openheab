#!/bin/bash
# Quick Stripe Configuration Checker
# Checks if Stripe is properly configured

set -e

echo "🔍 Stripe Configuration Check"
echo "=============================="
echo ""

# Load .env.local if it exists
if [ -f .env.local ]; then
  export $(cat .env.local | grep -v '^#' | xargs)
fi

# Check STRIPE_SECRET_KEY
if [ -z "$STRIPE_SECRET_KEY" ]; then
  echo "❌ STRIPE_SECRET_KEY: Not set"
  echo "   → Get from: Stripe Dashboard → Developers → API keys"
else
  if [[ "$STRIPE_SECRET_KEY" == sk_test_* ]]; then
    echo "✅ STRIPE_SECRET_KEY: Set (Test Mode)"
  elif [[ "$STRIPE_SECRET_KEY" == sk_live_* ]]; then
    echo "✅ STRIPE_SECRET_KEY: Set (Live Mode)"
  else
    echo "⚠️  STRIPE_SECRET_KEY: Format looks incorrect"
  fi
fi

# Check STRIPE_WEBHOOK_SECRET
if [ -z "$STRIPE_WEBHOOK_SECRET" ]; then
  echo "❌ STRIPE_WEBHOOK_SECRET: Not set"
  echo "   → Local: Run 'stripe listen --forward-to localhost:3000/api/stripe/webhook'"
  echo "   → Production: Get from Stripe Dashboard → Webhooks"
else
  if [[ "$STRIPE_WEBHOOK_SECRET" == whsec_* ]]; then
    echo "✅ STRIPE_WEBHOOK_SECRET: Set"
  else
    echo "⚠️  STRIPE_WEBHOOK_SECRET: Format looks incorrect (should start with 'whsec_')"
  fi
fi

# Check Stripe CLI
echo ""
if command -v stripe &> /dev/null; then
  STRIPE_VERSION=$(stripe --version 2>/dev/null || echo "installed")
  echo "✅ Stripe CLI: Installed ($STRIPE_VERSION)"
else
  echo "⚠️  Stripe CLI: Not installed"
  echo "   → Install: brew install stripe/stripe-cli/stripe"
fi

# Check CRON_SECRET
echo ""
if [ -z "$CRON_SECRET" ]; then
  echo "⚠️  CRON_SECRET: Not set (optional but recommended)"
  echo "   → Generate: openssl rand -hex 32"
else
  echo "✅ CRON_SECRET: Set"
fi

# Summary
echo ""
echo "=============================="
if [ -n "$STRIPE_SECRET_KEY" ] && [ -n "$STRIPE_WEBHOOK_SECRET" ]; then
  echo "✅ Stripe is configured!"
  echo ""
  echo "Next steps:"
  echo "  1. Create product & get Price ID"
  echo "  2. Update database: UPDATE subscription_plans SET stripe_price_id = 'price_xxxxx' WHERE id = 'pro';"
  echo "  3. Test webhook: ./scripts/test-webhook-local.sh"
  echo "  4. Test purchase: Go to Settings → Upgrade to Pro"
  echo "  5. Verify: See BILLING_VERIFICATION.md"
  echo ""
  echo "📚 Quick guide: STRIPE_QUICK_SETUP.md"
elif [ -n "$STRIPE_SECRET_KEY" ]; then
  echo "⚠️  Stripe partially configured"
  echo ""
  echo "Missing: STRIPE_WEBHOOK_SECRET"
  echo "  → Local: Run 'stripe listen --forward-to localhost:3000/api/stripe/webhook'"
  echo "  → Production: Get from Stripe Dashboard → Webhooks"
  echo ""
  echo "📚 Next: STRIPE_QUICK_SETUP.md → Step 4"
else
  echo "⚠️  Stripe configuration incomplete"
  echo ""
  echo "Missing: STRIPE_SECRET_KEY"
  echo "  → Get from: Stripe Dashboard → Developers → API keys"
  echo "  → Add to .env.local: STRIPE_SECRET_KEY=sk_live_xxxxx"
  echo ""
  echo "📚 Next: STRIPE_QUICK_SETUP.md → Step 1"
fi
