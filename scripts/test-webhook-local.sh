#!/bin/bash
# Local Webhook Testing Script
# Tests Stripe webhooks locally using Stripe CLI

set -e

echo "🧪 Testing Stripe Webhooks Locally"
echo ""

# Check if Stripe CLI is installed
if ! command -v stripe &> /dev/null; then
  echo "❌ Stripe CLI not installed"
  echo "   Install with: brew install stripe/stripe-cli/stripe"
  exit 1
fi

# Check if webhook secret is set
if [ -z "$STRIPE_WEBHOOK_SECRET" ]; then
  echo "⚠️  STRIPE_WEBHOOK_SECRET not set"
  echo "   This is OK for local testing (Stripe CLI provides its own secret)"
fi

echo "📡 Starting Stripe webhook listener..."
echo "   Forwarding to: http://localhost:3000/api/stripe/webhook"
echo ""
echo "💡 In another terminal, trigger test events:"
echo "   stripe trigger checkout.session.completed"
echo "   stripe trigger customer.subscription.updated"
echo "   stripe trigger invoice.payment_failed"
echo ""
echo "Press Ctrl+C to stop"
echo ""

# Start webhook listener
stripe listen --forward-to localhost:3000/api/stripe/webhook
