#!/bin/bash

# Manual Migration Application
# 
# For use when Supabase CLI is not configured with project link
# This script provides SQL to copy/paste into Supabase Dashboard

set -e

echo "=========================================="
echo "Manual Migration Application Guide"
echo "=========================================="
echo ""
echo "Since Supabase CLI requires project linking,"
echo "apply these migrations manually via Supabase Dashboard."
echo ""
echo "=========================================="
echo ""

MIGRATIONS=(
    "026_connector_marketplace.sql"
    "027_proof_compliance.sql"
    "028_proof_enforcement.sql"
    "029_watchdogs.sql"
    "030_failure_budget.sql"
)

for i in "${!MIGRATIONS[@]}"; do
    migration="${MIGRATIONS[$i]}"
    num=$((i + 1))
    
    echo "Migration $num of ${#MIGRATIONS[@]}: $migration"
    echo "----------------------------------------"
    
    if [ -f "supabase/migrations/$migration" ]; then
        echo "File: supabase/migrations/$migration"
        echo ""
        echo "SQL to run:"
        echo "---"
        cat "supabase/migrations/$migration"
        echo "---"
        echo ""
        echo "✅ Copy the SQL above and paste into Supabase Dashboard → SQL Editor"
        echo ""
        read -p "Press Enter to continue to next migration..."
        echo ""
    else
        echo "❌ File not found: supabase/migrations/$migration"
        echo ""
    fi
done

echo "=========================================="
echo "✅ All migrations displayed"
echo "=========================================="
echo ""
echo "Next: Verify migrations applied"
echo "  curl http://localhost:3000/api/healthz | jq '.validation.db'"
