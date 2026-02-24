#!/bin/bash
# Run Supabase migrations automatically

set -e

echo "🗄️  ExecuteOS Migration Runner"
echo "================================"
echo ""

# Check if Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
    echo "📦 Installing Supabase CLI..."
    npm install -g supabase
fi

# Read Supabase URL from environment or VERCEL_ENV_VARS.txt
if [ -f "VERCEL_ENV_VARS.txt" ]; then
    SUPABASE_URL=$(grep "NEXT_PUBLIC_SUPABASE_URL" VERCEL_ENV_VARS.txt | cut -d'=' -f2 | tr -d '"' | tr -d "'")
    SUPABASE_KEY=$(grep "SUPABASE_SERVICE_ROLE_KEY" VERCEL_ENV_VARS.txt | cut -d'=' -f2 | tr -d '"' | tr -d "'")
fi

# Extract project ref from URL
if [ -n "$SUPABASE_URL" ]; then
    PROJECT_REF=$(echo "$SUPABASE_URL" | sed 's|https://\([^.]*\)\.supabase\.co|\1|')
    echo "📋 Detected Supabase project: $PROJECT_REF"
fi

# Method 1: Use Supabase CLI with project ref
if [ -n "$PROJECT_REF" ]; then
    echo ""
    echo "🔗 Linking to Supabase project..."
    
    # Link to project
    supabase link --project-ref "$PROJECT_REF" --password "$SUPABASE_KEY" 2>/dev/null || {
        echo "⚠️  Link failed, trying alternative method..."
    }
    
    echo ""
    echo "📤 Pushing migrations..."
    supabase db push --db-url "$SUPABASE_URL" --password "$SUPABASE_KEY" 2>/dev/null || {
        echo "⚠️  Push failed, trying direct SQL method..."
    }
fi

# Method 2: Direct SQL execution via Supabase API
if [ -n "$SUPABASE_URL" ] && [ -n "$SUPABASE_KEY" ]; then
    echo ""
    echo "📤 Running migrations via Supabase API..."
    
    MIGRATIONS_DIR="supabase/migrations"
    
    if [ -d "$MIGRATIONS_DIR" ]; then
        for migration_file in "$MIGRATIONS_DIR"/*.sql; do
            if [ -f "$migration_file" ]; then
                echo "  Running: $(basename "$migration_file")"
                
                # Use Supabase REST API to execute SQL
                SQL_CONTENT=$(cat "$migration_file")
                
                curl -X POST \
                    "${SUPABASE_URL}/rest/v1/rpc/exec_sql" \
                    -H "apikey: ${SUPABASE_KEY}" \
                    -H "Authorization: Bearer ${SUPABASE_KEY}" \
                    -H "Content-Type: application/json" \
                    -d "{\"query\": $(echo "$SQL_CONTENT" | jq -Rs .)}" \
                    2>/dev/null || {
                    echo "    ⚠️  Migration may have already been applied or API method not available"
                    echo "    💡 Try running migrations via Supabase Dashboard → SQL Editor"
                }
            fi
        done
    else
        echo "⚠️  Migrations directory not found: $MIGRATIONS_DIR"
    fi
fi

# Method 3: Provide instructions for manual execution
echo ""
echo "📋 Alternative: Manual Migration Execution"
echo ""
echo "If automatic migration failed, run migrations manually:"
echo ""
echo "Option A: Via Supabase Dashboard"
echo "  1. Go to: https://supabase.com/dashboard/project/$PROJECT_REF"
echo "  2. Navigate to: SQL Editor"
echo "  3. Copy and paste each migration file from supabase/migrations/"
echo "  4. Run each migration in order"
echo ""
echo "Option B: Via Supabase CLI"
echo "  supabase link --project-ref $PROJECT_REF"
echo "  supabase db push"
echo ""
echo "Option C: Via psql (if you have direct database access)"
echo "  psql \"$SUPABASE_URL\" -f supabase/migrations/XXX_migration.sql"
echo ""
