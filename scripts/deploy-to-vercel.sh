#!/bin/bash
# Deploy ExecuteOS to Vercel with automatic environment variable setup

set -e

echo "🚀 ExecuteOS Deployment Script"
echo "================================"
echo ""

# Check if Vercel CLI is installed
if ! command -v vercel &> /dev/null; then
    echo "📦 Installing Vercel CLI..."
    npm install -g vercel
fi

# Check if logged in
if ! vercel whoami &> /dev/null; then
    echo "🔐 Please login to Vercel..."
    vercel login
fi

echo ""
echo "📋 Step 1: Adding Environment Variables to Vercel..."
echo ""

# Read environment variables from VERCEL_ENV_VARS.txt
ENV_FILE="VERCEL_ENV_VARS.txt"

if [ ! -f "$ENV_FILE" ]; then
    echo "❌ Error: $ENV_FILE not found"
    exit 1
fi

# Add each environment variable
while IFS='=' read -r key value; do
    # Skip comments and empty lines
    [[ "$key" =~ ^#.*$ ]] && continue
    [[ -z "$key" ]] && continue
    
    # Remove quotes if present
    value=$(echo "$value" | sed 's/^"//;s/"$//')
    
    echo "  Adding: $key"
    
    # Add to production environment
    echo "$value" | vercel env add "$key" production --force 2>/dev/null || {
        echo "    ⚠️  Variable may already exist, skipping..."
    }
    
    # Also add to preview and development
    echo "$value" | vercel env add "$key" preview --force 2>/dev/null || true
    echo "$value" | vercel env add "$key" development --force 2>/dev/null || true
    
done < "$ENV_FILE"

echo ""
echo "✅ Environment variables added!"
echo ""
echo "📦 Step 2: Building project..."
npm run build

echo ""
echo "🚀 Step 3: Deploying to Vercel Production..."
vercel --prod --yes

echo ""
echo "✅ Deployment complete!"
echo ""
echo "🔍 Step 4: Verifying deployment..."
echo ""
echo "Waiting 10 seconds for deployment to stabilize..."
sleep 10

APP_URL=$(grep "NEXT_PUBLIC_APP_URL" "$ENV_FILE" | cut -d'=' -f2 | tr -d '"' | tr -d "'")

if [ -z "$APP_URL" ]; then
    APP_URL="https://digi-runner.com"
fi

echo "Checking health endpoint..."
if curl -f -s "${APP_URL}/api/healthz" > /dev/null 2>&1; then
    echo "✅ Health check passed!"
else
    echo "⚠️  Health check failed - deployment may still be in progress"
fi

echo ""
echo "🎉 Deployment Summary:"
echo "  App URL: $APP_URL"
echo "  Health: ${APP_URL}/api/healthz"
echo "  Home: ${APP_URL}"
echo "  Onboarding: ${APP_URL}/onboarding"
echo ""
echo "📋 Next Steps:"
echo "  1. Configure Stripe webhook: ${APP_URL}/api/stripe/webhook"
echo "  2. Verify Google OAuth redirect URI"
echo "  3. Run database migrations (see scripts/run-migrations.sh)"
echo ""
