#!/bin/bash

# Quick Verification Script
# Checks if everything is set up correctly

set -e

echo "=========================================="
echo "Quick Verification"
echo "=========================================="
echo ""

# Check 1: Dev server running
echo "1. Checking dev server..."
if curl -s --max-time 2 http://localhost:3000/api/healthz > /dev/null 2>&1; then
    echo "   ✅ Dev server is running"
    echo ""
    echo "   Health check result:"
    curl -s http://localhost:3000/api/healthz | jq '.validation.db' 2>/dev/null || curl -s http://localhost:3000/api/healthz
else
    echo "   ⚠️  Dev server not running"
    echo "   Start with: npm run dev"
    echo ""
fi

echo ""

# Check 2: Migration files exist
echo "2. Checking migration files..."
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

# Check 3: Test files exist
echo "3. Checking test files..."
if [ -f "tests/certification-suite.test.ts" ]; then
    echo "   ✅ certification-suite.test.ts exists"
else
    echo "   ⚠️  certification-suite.test.ts not found"
fi

echo ""

# Check 4: Dev panel files exist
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

# Check 5: Validation files exist
echo "5. Checking validation files..."
VALIDATION_FILES=(
    "lib/validation/env-validator.ts"
    "lib/validation/db-validator.ts"
    "lib/validation/boot-validator.ts"
)

all_validation=true
for file in "${VALIDATION_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo "   ✅ $(basename $file)"
    else
        echo "   ❌ $file (missing)"
        all_validation=false
    fi
done

if [ "$all_validation" = true ]; then
    echo "   ✅ All validation files present"
else
    echo "   ⚠️  Some validation files missing"
fi

echo ""
echo "=========================================="
echo "Verification Summary"
echo "=========================================="
echo ""
echo "To verify migrations were applied:"
echo "  1. Start dev server: npm run dev"
echo "  2. Visit: http://localhost:3000/dev/perf"
echo "  3. Or check: curl http://localhost:3000/api/healthz | jq '.validation.db'"
echo ""
echo "To test connectors:"
echo "  Visit: http://localhost:3000/dev/connectors"
echo ""
echo "To check incidents:"
echo "  Visit: http://localhost:3000/dev/incidents"
echo ""
echo "To run tests:"
echo "  npm test tests/certification-suite.test.ts"
echo ""
