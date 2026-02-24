#!/bin/bash
# Helper script to add Stripe keys to .env.local

ENV_FILE=".env.local"

echo "🔑 Adding Stripe Keys to .env.local"
echo ""

# Check if .env.local exists
if [ ! -f "$ENV_FILE" ]; then
  echo "Creating $ENV_FILE..."
  touch "$ENV_FILE"
fi

# Check if STRIPE_SECRET_KEY already exists
if grep -q "STRIPE_SECRET_KEY=" "$ENV_FILE"; then
  echo "⚠️  STRIPE_SECRET_KEY already exists in $ENV_FILE"
  echo "   Please update manually or remove the old key first"
else
  echo "STRIPE_SECRET_KEY=sk_live_xxxxx  # Replace with your key from Stripe Dashboard" >> "$ENV_FILE"
  echo "✅ Added STRIPE_SECRET_KEY"
fi

# Check if publishable key already exists
if grep -q "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=" "$ENV_FILE"; then
  echo "⚠️  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY already exists in $ENV_FILE"
else
  echo "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_live_xxxxx  # Replace with your key from Stripe Dashboard" >> "$ENV_FILE"
  echo "✅ Added NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"
fi

echo ""
echo "✅ Done! Verify with: ./scripts/check-stripe-config.sh"
echo ""
echo "⚠️  Remember: Never commit .env.local to git!"
