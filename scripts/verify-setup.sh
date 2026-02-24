#!/bin/bash

# Verify Setup Script
# 
# Checks if everything is ready for testing

set -e

echo "=========================================="
echo "Verifying ExecuteOS Setup"
echo "=========================================="
echo ""

# Check 1: Migration files
echo "1. Checking migration files..."
MIGRATIONS=(
    "026_connector_marketplace.sql"
    "027_proof_compliance.sql"
    "028_proof_enforcement.sql"
    "029_watchdogs.sql"
    "030_failure_budget.sql"
)

all_exist=true
for migration in "${MIGRATIONS[@]}"; do
    if [ -f "supabase/migrations/$migration" ]; then
        echo "   ✅ $migration"
    else
        echo "   ❌ $migration (missing)"
        all_exist=false
    fi
done

if [ "$all_exist" = true ]; then
    echo "   ✅ All migration files present"
else
    echo "   ⚠️  Some migration files missing"
fi

echo ""

# Check 2: Dev server
echo "2. Checking dev server..."
if curl -s --max-time 3 http://localhost:3000/api/healthz > /dev/null 2>&1; then
    echo "   ✅ Dev server is running"
    
    # Try to get health status
    HEALTH=$(curl -s --max-time 5 http://localhost:3000/api/healthz 2>/dev/null || echo "{}")
    DB_STATUS=$(echo "$HEALTH" | jq -r '.validation.db.missing // "unknown"' 2>/dev/null || echo "unknown")
    
    if [ "$DB_STATUS" != "unknown" ]; then
        echo "   📊 Database validation:"
        echo "      Missing tables: $DB_STATUS"
        if [ "$DB_STATUS" = "0" ] || [ "$DB_STATUS" = "null" ]; then
            echo "      ✅ All tables present"
        else
            echo "      ⚠️  Some tables missing - run migrations"
        fi
    fi
else
    echo "   ⚠️  Dev server not running"
    echo "      Start with: npm run dev"
fi

echo ""

# Check 3: Test files
echo "3. Checking test files..."
if [ -f "tests/certification-suite.test.ts" ]; then
    echo "   ✅ certification-suite.test.ts exists"
else
    echo "   ❌ certification-suite.test.ts missing"
fi

if [ -f "tests/helpers/test-timeouts.ts" ]; then
    echo "   ✅ Test helpers present"
else
    echo "   ⚠️  Test helpers missing"
fi

echo ""

# Check 4: Dev panels
echo "4. Checking dev panel files..."
PANELS=(
    "app/dev/perf/page.tsx"
    "app/dev/connectors/page.tsx"
    "app/dev/incidents/page.tsx"
)

all_panels=true
for panel in "${PANELS[@]}"; do
    if [ -f "$panel" ]; then
        echo "   ✅ $(basename $(dirname $panel))/$(basename $panel)"
    else
        echo "   ❌ $panel (missing)"
        all_panels=false
    fi
done

if [ "$all_panels" = true ]; then
    echo "   ✅ All dev panels present"
else
    echo "   ⚠️  Some dev panels missing"
fi

echo ""

# Check 5: Environment variables
echo "5. Checking environment variables..."
if [ -f ".env.local" ]; then
    echo "   ✅ .env.local exists"
    
    # Check for critical vars (without exposing values)
    if grep -q "NEXT_PUBLIC_SUPABASE_URL" .env.local 2>/dev/null; then
        echo "   ✅ NEXT_PUBLIC_SUPABASE_URL set"
    else
        echo "   ⚠️  NEXT_PUBLIC_SUPABASE_URL not found"
    fi
    
    if grep -q "OPENAI_API_KEY" .env.local 2>/dev/null; then
        echo "   ✅ OPENAI_API_KEY set"
    else
        echo "   ⚠️  OPENAI_API_KEY not found"
    fi
else
    echo "   ⚠️  .env.local not found"
fi

echo ""

# Summary
echo "=========================================="
echo "Summary"
echo "=========================================="
echo ""

if [ "$all_exist" = true ] && curl -s --max-time 3 http://localhost:3000/api/healthz > /dev/null 2>&1; then
    echo "✅ Ready to test!"
    echo ""
    echo "Next steps:"
    echo "  1. Verify migrations applied (check health endpoint)"
    echo "  2. Test dev panels: http://localhost:3000/dev/perf"
    echo "  3. Run tests: npm test tests/certification-suite.test.ts"
else
    echo "⚠️  Setup incomplete"
    echo ""
    if [ "$all_exist" != true ]; then
        echo "  - Migration files missing"
    fi
    if ! curl -s --max-time 3 http://localhost:3000/api/healthz > /dev/null 2>&1; then
        echo "  - Dev server not running (start with: npm run dev)"
    fi
    echo ""
    echo "See NEXT_STEPS_CHECKLIST.md for details"
fi
