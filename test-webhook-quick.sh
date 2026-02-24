#!/bin/bash
# Quick webhook test helper

echo "🧪 Testing Stripe Webhook"
echo "=========================="
echo ""

# Check if dev server is running
if ! lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "⚠️  Dev server not running on port 3000"
    echo "   Start it with: npm run dev"
    echo ""
fi

# Check if stripe CLI is installed
if ! command -v stripe &> /dev/null; then
    echo "❌ Stripe CLI not installed"
    echo "   Install: brew install stripe/stripe-cli/stripe"
    exit 1
fi

# Check if webhook listener is running
if ! pgrep -f "stripe listen" > /dev/null; then
    echo "⚠️  Webhook listener not running"
    echo ""
    echo "Start it in another terminal:"
    echo "  stripe listen --forward-to localhost:3000/api/stripe/webhook"
    echo ""
    read -p "Press Enter to continue anyway..."
fi

echo "📡 Triggering test webhook event..."
echo ""

stripe trigger checkout.session.completed

echo ""
echo "✅ Test event sent!"
echo ""
echo "Next steps:"
echo "  1. Check dev server logs for webhook received"
echo "  2. Verify in database:"
echo "     SELECT * FROM stripe_events ORDER BY created_at DESC LIMIT 1;"
echo ""
