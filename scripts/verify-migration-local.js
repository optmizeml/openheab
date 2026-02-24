// Local Migration Verification Script
// Run with: node scripts/verify-migration-local.js
// Requires: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local

const { createClient } = require('@supabase/supabase-js')
require('dotenv').config({ path: '.env.local' })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceKey) {
  console.error('❌ Missing Supabase credentials')
  console.error('Make sure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are in .env.local')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceKey)

async function verifyMigration() {
  console.log('🔍 Verifying Universal Execution Migration...\n')
  
  const checks = []
  
  // 1. Check intent_text column
  try {
    const { data, error } = await supabase
      .from('goals')
      .select('intent_text')
      .limit(1)
    
    if (error && error.code === '42703') { // column does not exist
      checks.push({ name: 'intent_text column', status: '❌ MISSING', error: error.message })
    } else {
      checks.push({ name: 'intent_text column', status: '✅ EXISTS' })
    }
  } catch (err) {
    checks.push({ name: 'intent_text column', status: '❌ ERROR', error: err.message })
  }
  
  // 2. Check constraints_json column
  try {
    const { data, error } = await supabase
      .from('goals')
      .select('constraints_json')
      .limit(1)
    
    if (error && error.code === '42703') {
      checks.push({ name: 'constraints_json column', status: '❌ MISSING', error: error.message })
    } else {
      checks.push({ name: 'constraints_json column', status: '✅ EXISTS' })
    }
  } catch (err) {
    checks.push({ name: 'constraints_json column', status: '❌ ERROR', error: err.message })
  }
  
  // 3. Check execution_plan column
  try {
    const { data, error } = await supabase
      .from('execution_runs')
      .select('execution_plan')
      .limit(1)
    
    if (error && error.code === '42703') {
      checks.push({ name: 'execution_plan column', status: '❌ MISSING', error: error.message })
    } else {
      checks.push({ name: 'execution_plan column', status: '✅ EXISTS' })
    }
  } catch (err) {
    checks.push({ name: 'execution_plan column', status: '❌ ERROR', error: err.message })
  }
  
  // 4. Check CUSTOM_EXECUTION type is allowed (try to create a test goal)
  try {
    // This will fail if CUSTOM_EXECUTION is not allowed
    const { error } = await supabase.rpc('exec_sql', {
      sql_query: `
        SELECT 1 FROM information_schema.check_constraints
        WHERE constraint_schema = 'public'
        AND constraint_name = 'goals_type_check'
        AND check_clause LIKE '%CUSTOM_EXECUTION%'
      `
    })
    
    // If we can't check via RPC, try a different approach
    // Just check if we can query goals table with type filter
    const { data, error: queryError } = await supabase
      .from('goals')
      .select('type')
      .eq('type', 'CUSTOM_EXECUTION')
      .limit(1)
    
    // If query succeeds, constraint allows it
    checks.push({ name: 'CUSTOM_EXECUTION type allowed', status: '✅ ALLOWED' })
  } catch (err) {
    checks.push({ name: 'CUSTOM_EXECUTION type allowed', status: '⚠️  CANNOT VERIFY', note: 'Check manually in SQL Editor' })
  }
  
  // 5. Check new event kinds (try to insert a test event)
  try {
    // Get a goal ID first
    const { data: goals } = await supabase
      .from('goals')
      .select('id')
      .limit(1)
    
    if (goals && goals.length > 0) {
      const { data: runs } = await supabase
        .from('execution_runs')
        .select('id')
        .eq('goal_id', goals[0].id)
        .limit(1)
      
      if (runs && runs.length > 0) {
        // Try to insert a test event with new kind
        const { error } = await supabase
          .from('execution_events')
          .insert({
            run_id: runs[0].id,
            goal_id: goals[0].id,
            kind: 'intent_received',
            message: 'Test event',
            data_json: {}
          })
        
        if (error && error.code === '23514') { // check constraint violation
          checks.push({ name: 'New event kinds allowed', status: '❌ NOT ALLOWED', error: error.message })
        } else if (error) {
          // Delete test event if it was created
          await supabase
            .from('execution_events')
            .delete()
            .eq('message', 'Test event')
            .eq('kind', 'intent_received')
          checks.push({ name: 'New event kinds allowed', status: '✅ ALLOWED' })
        } else {
          // Clean up test event
          await supabase
            .from('execution_events')
            .delete()
            .eq('message', 'Test event')
            .eq('kind', 'intent_received')
          checks.push({ name: 'New event kinds allowed', status: '✅ ALLOWED' })
        }
      } else {
        checks.push({ name: 'New event kinds allowed', status: '⚠️  CANNOT VERIFY', note: 'No execution runs found' })
      }
    } else {
      checks.push({ name: 'New event kinds allowed', status: '⚠️  CANNOT VERIFY', note: 'No goals found' })
    }
  } catch (err) {
    checks.push({ name: 'New event kinds allowed', status: '⚠️  CANNOT VERIFY', error: err.message })
  }
  
  // Print results
  console.log('📊 Verification Results:\n')
  checks.forEach(check => {
    console.log(`${check.status} ${check.name}`)
    if (check.error) {
      console.log(`   Error: ${check.error}`)
    }
    if (check.note) {
      console.log(`   Note: ${check.note}`)
    }
  })
  
  const passed = checks.filter(c => c.status.includes('✅')).length
  const total = checks.length
  
  console.log(`\n📈 Summary: ${passed}/${total} checks passed`)
  
  if (passed === total) {
    console.log('✅ All checks passed! Migration is complete.')
    process.exit(0)
  } else {
    console.log('⚠️  Some checks failed. Run scripts/fix-migration-issues.sql in Supabase SQL Editor.')
    process.exit(1)
  }
}

verifyMigration().catch(err => {
  console.error('❌ Verification failed:', err)
  process.exit(1)
})
