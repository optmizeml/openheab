/**
 * Beta Features Verification Script
 * Quick verification that all beta features are properly implemented
 */

import { createClient } from '@supabase/supabase-js'

// This is a verification script - run manually or in a test environment
// Not meant for production use

async function verifyBetaFeatures() {
  console.log('🔍 Verifying Beta Features...\n')

  // Check 1: Environment variables
  console.log('1. Checking environment variables...')
  const closedBeta = process.env.CLOSED_BETA === 'true'
  const allowlist = process.env.CLOSED_BETA_ALLOWLIST || ''
  const publicBeta = process.env.NEXT_PUBLIC_CLOSED_BETA === 'true'

  console.log(`   CLOSED_BETA: ${closedBeta ? '✅' : '❌'}`)
  console.log(`   CLOSED_BETA_ALLOWLIST: ${allowlist ? '✅' : '⚠️  (empty - allows all)'}`)
  console.log(`   NEXT_PUBLIC_CLOSED_BETA: ${publicBeta ? '✅' : '❌'}`)

  // Check 2: Database tables
  console.log('\n2. Checking database tables...')
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.log('   ⚠️  Supabase credentials not found - skipping DB checks')
  } else {
    const supabase = createClient(supabaseUrl, supabaseKey)

    // Check beta_interactions table
    const { data: interactions, error: interactionsError } = await supabase
      .from('beta_interactions')
      .select('id')
      .limit(1)

    console.log(`   beta_interactions table: ${interactionsError ? '❌' : '✅'}`)
    if (interactionsError) {
      console.log(`      Error: ${interactionsError.message}`)
    }

    // Check beta_telemetry table
    const { data: telemetry, error: telemetryError } = await supabase
      .from('beta_telemetry')
      .select('id')
      .limit(1)

    console.log(`   beta_telemetry table: ${telemetryError ? '❌' : '✅'}`)
    if (telemetryError) {
      console.log(`      Error: ${telemetryError.message}`)
    }

    // Check goals.outcome_status column
    const { data: goals, error: goalsError } = await supabase
      .from('goals')
      .select('outcome_status')
      .limit(1)

    console.log(`   goals.outcome_status column: ${goalsError ? '❌' : '✅'}`)
    if (goalsError) {
      console.log(`      Error: ${goalsError.message}`)
    }
  }

  // Check 3: Code files exist
  console.log('\n3. Checking code files...')
  const fs = require('fs')
  const path = require('path')

  const requiredFiles = [
    'lib/executeos/beta-mode.ts',
    'lib/executeos/beta-telemetry.ts',
    'lib/executeos/outcome-verification.ts',
    'app/dev/operator-review/page.tsx',
    'app/api/beta/check-day2/route.ts',
  ]

  for (const file of requiredFiles) {
    const exists = fs.existsSync(path.join(process.cwd(), file))
    console.log(`   ${file}: ${exists ? '✅' : '❌'}`)
  }

  console.log('\n✅ Verification complete!')
  console.log('\n📋 Next steps:')
  console.log('   1. Run migration: supabase/migrations/024_closed_beta.sql')
  console.log('   2. Set environment variables')
  console.log('   3. Run manual tests from BETA_TEST_SCRIPT.md')
}

// Run if called directly
if (require.main === module) {
  verifyBetaFeatures().catch(console.error)
}

export { verifyBetaFeatures }
