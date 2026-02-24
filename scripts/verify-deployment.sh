#!/bin/bash
# Verify deployment after going live

set -e

echo "🔍 ExecuteOS Deployment Verification"
echo "====================================="
echo ""

# Read app URL
if [ -f "VERCEL_ENV_VARS.txt" ]; then
    APP_URL=$(grep "NEXT_PUBLIC_APP_URL" VERCEL_ENV_VARS.txt | cut -d'=' -f2 | tr -d '"' | tr -d "'")
else
    APP_URL="https://digi-runner.com"
fi

echo "🌐 App URL: $APP_URL"
echo ""

# Check health endpoint
echo "1️⃣  Checking health endpoint..."
if curl -f -s "${APP_URL}/api/healthz" > /dev/null 2>&1; then
    echo "   ✅ Health check passed"
else
    echo "   ❌ Health check failed"
    exit 1
fi

# Check home page
echo ""
echo "2️⃣  Checking home page..."
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "${APP_URL}")
if [ "$HTTP_CODE" = "200" ]; then
    echo "   ✅ Home page loads (HTTP $HTTP_CODE)"
else
    echo "   ⚠️  Home page returned HTTP $HTTP_CODE"
fi

# Check onboarding page
echo ""
echo "3️⃣  Checking onboarding page..."
ONBOARDING_CODE=$(curl -s -o /dev/null -w "%{http_code}" "${APP_URL}/onboarding")
if [ "$ONBOARDING_CODE" = "200" ] || [ "$ONBOARDING_CODE" = "302" ]; then
    echo "   ✅ Onboarding page accessible (HTTP $ONBOARDING_CODE)"
else
    echo "   ⚠️  Onboarding page returned HTTP $ONBOARDING_CODE"
fi

# Check API endpoints
echo ""
echo "4️⃣  Checking API endpoints..."
API_ENDPOINTS=(
    "/api/healthz"
    "/api/conversation/stream"
)

for endpoint in "${API_ENDPOINTS[@]}"; do
    CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST "${APP_URL}${endpoint}" -H "Content-Type: application/json" -d '{}' 2>/dev/null || echo "000")
    if [ "$CODE" = "200" ] || [ "$CODE" = "401" ] || [ "$CODE" = "400" ]; then
        echo "   ✅ ${endpoint} responds (HTTP $CODE)"
    else
        echo "   ⚠️  ${endpoint} returned HTTP $CODE"
    fi
done

echo ""
echo "✅ Verification complete!"
echo ""
echo "📋 Post-Deploy Checklist:"
echo "  [ ] Stripe webhook configured: ${APP_URL}/api/stripe/webhook"
echo "  [ ] Google OAuth redirect URI verified"
echo "  [ ] Database migrations applied"
echo "  [ ] Test onboarding flow"
echo "  [ ] Monitor Sentry for errors"
echo ""
