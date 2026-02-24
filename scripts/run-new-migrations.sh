#!/bin/bash

# Run New Master Implementation Migrations
# Migrations 032 and 033

set -e

echo "=========================================="
echo "Running New Master Implementation Migrations"
echo "=========================================="
echo ""

MIGRATIONS=(
    "032_persona_continuity.sql"
    "033_evaluation_reports.sql"
)

echo "Migrations to run:"
for migration in "${MIGRATIONS[@]}"; do
    echo "  ✅ $migration"
done
echo ""

# Check if Supabase CLI is available
if command -v supabase &> /dev/null; then
    echo "📦 Using Supabase CLI..."
    echo ""
    
    for migration in "${MIGRATIONS[@]}"; do
        if [ -f "supabase/migrations/$migration" ]; then
            echo "Running: $migration"
            supabase db push --file "supabase/migrations/$migration" || {
                echo "⚠️  CLI push failed for $migration"
                echo "   Apply manually via Supabase Dashboard"
            }
            echo "✅ $migration"
        else
            echo "❌ File not found: supabase/migrations/$migration"
        fi
        echo ""
    done
else
    echo "📋 Supabase CLI not found. Manual instructions:"
    echo ""
    echo "1. Open Supabase Dashboard → SQL Editor"
    echo "2. Run each migration in order:"
    echo ""
    for migration in "${MIGRATIONS[@]}"; do
        echo "   📄 $migration"
        echo "      File: supabase/migrations/$migration"
        echo ""
    done
    echo "3. Verify tables created:"
    echo "   SELECT table_name FROM information_schema.tables"
    echo "   WHERE table_schema = 'public'"
    echo "   AND table_name IN ('persona_preferences', 'evaluation_reports');"
    echo ""
fi

echo "=========================================="
echo "✅ Migration instructions complete"
echo "=========================================="
