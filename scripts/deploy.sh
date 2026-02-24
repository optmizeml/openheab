#!/bin/bash
# Deploy ExecuteOS to Vercel Production

set -e

echo "🚀 Deploying ExecuteOS to Production..."
echo ""

# Check if vercel is available
if command -v vercel &> /dev/null; then
    VERCEL_CMD="vercel"
elif [ -f "node_modules/.bin/vercel" ]; then
    VERCEL_CMD="npx vercel"
else
    echo "❌ Vercel CLI not found. Installing..."
    npm install --save-dev vercel
    VERCEL_CMD="npx vercel"
fi

echo "📋 Before deploying, make sure you've:"
echo "   1. Added all environment variables to Vercel Dashboard"
echo "   2. See DEPLOYMENT_KEYS.md for complete list"
echo ""
read -p "Have you added all environment variables to Vercel? (y/n) " -n 1 -r
echo ""

if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "⚠️  Please add environment variables first:"
    echo "   - Go to Vercel Dashboard → Your Project → Settings → Environment Variables"
    echo "   - Copy all variables from DEPLOYMENT_KEYS.md"
    echo "   - Set environment to Production"
    exit 1
fi

echo "🚀 Deploying to production..."
$VERCEL_CMD --prod

echo ""
echo "✅ Deployment complete!"
echo ""
echo "📋 Next steps:"
echo "   1. Verify health: https://digi-runner.com/api/healthz"
echo "   2. Test home page: https://digi-runner.com"
echo "   3. Configure Stripe webhook (see DEPLOYMENT_KEYS.md)"
echo "   4. Update Google OAuth redirect URI (see DEPLOYMENT_KEYS.md)"
