#!/bin/bash
# Quick script to add all environment variables to Vercel

set -e

echo "🔐 Vercel Environment Variable Setup"
echo "======================================"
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

ENV_FILE="VERCEL_ENV_VARS.txt"

if [ ! -f "$ENV_FILE" ]; then
    echo "❌ Error: $ENV_FILE not found"
    exit 1
fi

echo "📋 Reading environment variables from $ENV_FILE..."
echo ""

# Count variables
VAR_COUNT=$(grep -v '^#' "$ENV_FILE" | grep -v '^$' | grep '=' | wc -l | tr -d ' ')
echo "Found $VAR_COUNT environment variables"
echo ""

read -p "Add these to Vercel? (y/n) " -n 1 -r
echo ""

if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Cancelled."
    exit 0
fi

echo ""
echo "Adding environment variables..."
echo ""

# Add each variable
while IFS='=' read -r key value; do
    # Skip comments and empty lines
    [[ "$key" =~ ^#.*$ ]] && continue
    [[ -z "$key" ]] && continue
    
    # Remove quotes if present
    value=$(echo "$value" | sed 's/^"//;s/"$//' | sed "s/^'//;s/'$//")
    
    echo "  📝 $key"
    
    # Add to production
    echo "$value" | vercel env add "$key" production 2>/dev/null && {
        echo "     ✅ Added to production"
    } || {
        echo "     ⚠️  Already exists or failed (may need manual update)"
    }
    
    # Add to preview
    echo "$value" | vercel env add "$key" preview 2>/dev/null && {
        echo "     ✅ Added to preview"
    } || {
        echo "     ⚠️  Preview: skipped"
    }
    
    # Add to development
    echo "$value" | vercel env add "$key" development 2>/dev/null && {
        echo "     ✅ Added to development"
    } || {
        echo "     ⚠️  Development: skipped"
    }
    
    echo ""
    
done < "$ENV_FILE"

echo "✅ Environment variables setup complete!"
echo ""
echo "🚀 Next step: Deploy with 'npm run deploy' or 'vercel --prod'"
echo ""
