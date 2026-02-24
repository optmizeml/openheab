// Script to automatically run the first migration via Supabase API
// This creates the identity_profiles table that's causing the error

const { createClient } = require('@supabase/supabase-js')
const fs = require('fs')
const path = require('path')

async function runMigration() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !serviceKey) {
    console.error('❌ Missing Supabase credentials in environment')
    console.error('Make sure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set')
    process.exit(1)
  }

  const supabase = createClient(supabaseUrl, serviceKey)

  // Read the first migration file
  const migrationPath = path.join(__dirname, '../supabase/migrations/001_initial_schema.sql')
  
  if (!fs.existsSync(migrationPath)) {
    console.error('❌ Migration file not found:', migrationPath)
    process.exit(1)
  }

  const sql = fs.readFileSync(migrationPath, 'utf8')

  console.log('🔄 Running migration 001_initial_schema.sql...')
  
  try {
    // Execute SQL via Supabase REST API
    const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql })
    
    if (error) {
      // Try direct REST API call
      const response = await fetch(`${supabaseUrl}/rest/v1/rpc/exec_sql`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': serviceKey,
          'Authorization': `Bearer ${serviceKey}`
        },
        body: JSON.stringify({ sql_query: sql })
      })

      if (!response.ok) {
        console.error('❌ Error running migration:', await response.text())
        console.log('\n⚠️  Automated migration not available via API')
        console.log('📋 Please run the migration manually in Supabase SQL Editor:')
        console.log('   https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp/sql/new')
        console.log('\n   Copy and paste the contents of:')
        console.log('   supabase/migrations/001_initial_schema.sql')
        process.exit(1)
      }
    }

    console.log('✅ Migration completed successfully!')
  } catch (err) {
    console.error('❌ Error:', err.message)
    console.log('\n⚠️  Automated migration requires manual setup')
    console.log('📋 Please run this SQL in Supabase SQL Editor:')
    console.log('   https://supabase.com/dashboard/project/qdzmseeidiynvotgzdmp/sql/new')
    console.log('\n   File: supabase/migrations/001_initial_schema.sql')
  }
}

runMigration()
