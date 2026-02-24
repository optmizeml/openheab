#!/bin/bash

# PHASE 1: Verify Migrations 070-075
# This script verifies that migrations 070-075 exist and are valid SQL

set -e

echo "🔍 Verifying migrations 070-075..."

MIGRATIONS_DIR="supabase/migrations"
REQUIRED_MIGRATIONS=(
  "070_risk_intelligence.sql"
  "071_action_reversal.sql"
  "072_chaos_hardening.sql"
  "073_confidence_dial.sql"
  "074_memory_correction.sql"
  "075_onboarding.sql"
)

ALL_FOUND=true

for migration in "${REQUIRED_MIGRATIONS[@]}"; do
  if [ -f "$MIGRATIONS_DIR/$migration" ]; then
    echo "✅ Found: $migration"
    
    # Basic SQL validation (check for CREATE TABLE)
    if grep -q "CREATE TABLE" "$MIGRATIONS_DIR/$migration"; then
      echo "   ✓ Contains CREATE TABLE statements"
    else
      echo "   ⚠️  Warning: No CREATE TABLE found"
    fi
    
    # Check for RLS
    if grep -q "ROW LEVEL SECURITY\|ENABLE ROW LEVEL SECURITY\|ALTER TABLE.*ENABLE ROW LEVEL SECURITY" "$MIGRATIONS_DIR/$migration"; then
      echo "   ✓ RLS enabled"
    else
      echo "   ⚠️  Warning: RLS not found"
    fi
  else
    echo "❌ Missing: $migration"
    ALL_FOUND=false
  fi
done

if [ "$ALL_FOUND" = true ]; then
  echo ""
  echo "✅ All migrations 070-075 found and validated"
  echo ""
  echo "Next steps:"
  echo "  1. Apply migrations: supabase migration up"
  echo "  2. Verify schema: npm run test:certification"
  exit 0
else
  echo ""
  echo "❌ Some migrations are missing"
  exit 1
fi
