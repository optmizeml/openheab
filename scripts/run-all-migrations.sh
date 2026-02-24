#!/bin/bash

# Run All Production-Grade Migrations
# 
# Executes all 5 new migrations in order

set -e

echo "=========================================="
echo "Running Production-Grade Migrations"
echo "=========================================="
echo ""

# Check if Supabase CLI is available
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI not found"
    echo "Install: npm install -g supabase"
    exit 1
fi

# Check if .env.local exists
if [ ! -f .env.local ]; then
    echo "⚠️  .env.local not found"
    echo "Make sure you have NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set"
fi

MIGRATIONS=(
    "026_connector_marketplace.sql"
    "027_proof_compliance.sql"
    "028_proof_enforcement.sql"
    "029_watchdogs.sql"
    "030_failure_budget.sql"
)

echo "Migrations to run:"
for migration in "${MIGRATIONS[@]}"; do
    echo "  - $migration"
done
echo ""

read -p "Continue? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Cancelled"
    exit 1
fi

echo ""
echo "Running migrations..."
echo ""

for migration in "${MIGRATIONS[@]}"; do
    echo "📦 Running: $migration"
    
    if [ -f "supabase/migrations/$migration" ]; then
        # Use Supabase CLI to apply migration
        supabase db push --file "supabase/migrations/$migration" || {
            echo "❌ Failed to apply $migration"
            echo "You may need to apply manually via Supabase dashboard"
            echo "File: supabase/migrations/$migration"
            exit 1
        }
        echo "✅ $migration applied"
    else
        echo "⚠️  File not found: supabase/migrations/$migration"
        echo "   Apply manually via Supabase dashboard"
    fi
    
    echo ""
done

echo "=========================================="
echo "✅ All migrations complete"
echo "=========================================="
echo ""
echo "Next steps:"
echo "  1. Verify tables exist: Check Supabase dashboard"
echo "  2. Run health check: curl http://localhost:3000/api/healthz"
echo "  3. Test certification suite: npm test tests/certification-suite.test.ts"
