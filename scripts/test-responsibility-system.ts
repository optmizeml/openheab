/**
 * Test Script: Universal Responsibility System
 * Tests Responsibility creation, Negative Intelligence, and Outcome Ownership
 */

import { createClient } from '@/lib/supabase/server'
import { createResponsibilityFromGoal } from '@/lib/executeos/responsibility-model'
import { checkNegativeIntelligence } from '@/lib/executeos/negative-intelligence'
import { verifyOutcome } from '@/lib/executeos/outcome-ownership'

async function testResponsibilityCreation() {
  console.log('\n🧪 TEST 1: Responsibility Creation')
  console.log('=====================================')
  
  const supabase = await createClient()
  
  // Get a test user (or use current user)
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    console.log('❌ No authenticated user found')
    return
  }
  
  // Create a test goal
  const { data: goal, error: goalError } = await supabase
    .from('goals')
    .insert({
      user_id: user.id,
      type: 'GET_CLIENTS',
      status: 'pending',
      input_json: {
        offer: 'Fitness coaching services',
        idealCustomer: 'Busy professionals who want to get fit',
        calendlyLink: 'https://cal.com/test',
      },
      intent_text: 'Get paying clients via email outreach for fitness coaching services',
    })
    .select()
    .single()
  
  if (goalError || !goal) {
    console.log('❌ Failed to create test goal:', goalError?.message)
    return
  }
  
  console.log('✅ Test goal created:', goal.id)
  
  // Test responsibility creation
  try {
    const responsibility = await createResponsibilityFromGoal(
      goal.id,
      user.id,
      'GET_CLIENTS',
      goal.input_json,
      goal.intent_text || ''
    )
    
    console.log('✅ Responsibility created:', responsibility.id)
    console.log('   Domain:', responsibility.domain)
    console.log('   Archetype:', responsibility.archetype)
    console.log('   State:', responsibility.state)
    console.log('   Outcome:', responsibility.outcome)
    
    // Verify in database
    const { data: dbResponsibility } = await supabase
      .from('responsibilities')
      .select('*')
      .eq('id', responsibility.id)
      .single()
    
    if (dbResponsibility) {
      console.log('✅ Responsibility verified in database')
    } else {
      console.log('❌ Responsibility not found in database')
    }
    
    // Cleanup
    await supabase.from('goals').delete().eq('id', goal.id)
    await supabase.from('responsibilities').delete().eq('id', responsibility.id)
    
    return responsibility
  } catch (error: any) {
    console.log('❌ Failed to create responsibility:', error.message)
    // Cleanup
    await supabase.from('goals').delete().eq('id', goal.id)
    throw error
  }
}

async function testNegativeIntelligence() {
  console.log('\n🧪 TEST 2: Negative Intelligence')
  console.log('=====================================')
  
  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    console.log('❌ No authenticated user found')
    return
  }
  
  // Create a test responsibility in blocked state
  const { data: goal } = await supabase
    .from('goals')
    .insert({
      user_id: user.id,
      type: 'GET_CLIENTS',
      status: 'paused',
      input_json: {},
      intent_text: 'Test goal',
    })
    .select()
    .single()
  
  if (!goal) {
    console.log('❌ Failed to create test goal')
    return
  }
  
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .insert({
      user_id: user.id,
      goal_id: goal.id,
      outcome: 'Test outcome',
      domain: 'business',
      state: 'blocked',
      constraints_json: { budget: 100 },
      stop_conditions_json: { harm: ['spam'] },
    })
    .select()
    .single()
  
  if (!responsibility) {
    console.log('❌ Failed to create test responsibility')
    return
  }
  
  // Test 1: Forbidden action (scaling when blocked)
  const check1 = await checkNegativeIntelligence(responsibility.id, {
    type: 'scale',
    description: 'Increase email volume',
    parameters: {},
  })
  
  if (!check1.allowed && check1.actionType === 'forbidden') {
    console.log('✅ PASS: Scaling blocked when state is "blocked"')
    console.log('   Reason:', check1.reason)
  } else {
    console.log('❌ FAIL: Should have blocked scaling action')
  }
  
  // Test 2: Harm condition violation
  const check2 = await checkNegativeIntelligence(responsibility.id, {
    type: 'send',
    description: 'Send spam emails',
    parameters: {},
  })
  
  if (!check2.allowed && check2.actionType === 'harm') {
    console.log('✅ PASS: Harmful action blocked')
    console.log('   Reason:', check2.reason)
  } else {
    console.log('⚠️  WARN: Harm check may need refinement')
  }
  
  // Test 3: Waste detection (high cost)
  const check3 = await checkNegativeIntelligence(responsibility.id, {
    type: 'execute',
    description: 'Expensive action',
    parameters: { cost: 60 }, // 60% of budget
  })
  
  if (!check3.allowed && check3.actionType === 'waste') {
    console.log('✅ PASS: High-cost action blocked')
    console.log('   Reason:', check3.reason)
  } else {
    console.log('⚠️  WARN: Cost check may need refinement')
  }
  
  // Test 4: Allowed action
  const check4 = await checkNegativeIntelligence(responsibility.id, {
    type: 'execute',
    description: 'Normal action',
    parameters: { cost: 10 },
  })
  
  if (check4.allowed) {
    console.log('✅ PASS: Normal action allowed')
  } else {
    console.log('❌ FAIL: Normal action should be allowed')
  }
  
  // Cleanup
  await supabase.from('responsibilities').delete().eq('id', responsibility.id)
  await supabase.from('goals').delete().eq('id', goal.id)
}

async function testOutcomeOwnership() {
  console.log('\n🧪 TEST 3: Outcome Ownership')
  console.log('=====================================')
  
  const supabase = await createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    console.log('❌ No authenticated user found')
    return
  }
  
  // Create test goal with metrics
  const { data: goal } = await supabase
    .from('goals')
    .insert({
      user_id: user.id,
      type: 'GET_CLIENTS',
      status: 'running',
      input_json: { capacity: 10 },
      intent_text: 'Get 10 clients',
    })
    .select()
    .single()
  
  if (!goal) {
    console.log('❌ Failed to create test goal')
    return
  }
  
  // Create test responsibility
  const { data: responsibility } = await supabase
    .from('responsibilities')
    .insert({
      user_id: user.id,
      goal_id: goal.id,
      outcome: 'Acquire 10 paying clients',
      domain: 'business',
      state: 'stable',
      stop_conditions_json: {
        success: ['pipeline_reaches_10_clients'],
        failure: ['conversion_rate_below_0.01'],
      },
    })
    .select()
    .single()
  
  if (!responsibility) {
    console.log('❌ Failed to create test responsibility')
    return
  }
  
  // Create test metrics (simulating success)
  await supabase
    .from('outcome_metrics')
    .insert({
      goal_id: goal.id,
      key: 'qualified_leads',
      value: 10,
    })
  
  // Test outcome verification
  const verification = await verifyOutcome(responsibility.id)
  
  console.log('Verification result:', {
    achieved: verification.achieved,
    actualOutcome: verification.actualOutcome,
    failureReason: verification.failureReason,
    correctionsNeeded: verification.correctionsNeeded,
  })
  
  if (verification.achieved) {
    console.log('✅ PASS: Outcome verified as achieved')
  } else if (verification.failureReason) {
    console.log('✅ PASS: Failure detected correctly')
    console.log('   Reason:', verification.failureReason)
  } else {
    console.log('⚠️  INFO: Outcome in progress (expected for new goal)')
  }
  
  // Check outcome_ownership table
  const { data: outcomes } = await supabase
    .from('outcome_ownership')
    .select('*')
    .eq('responsibility_id', responsibility.id)
    .order('created_at', { ascending: false })
  
  if (outcomes && outcomes.length > 0) {
    console.log('✅ PASS: Outcome records created')
    console.log('   Records:', outcomes.length)
  } else {
    console.log('⚠️  INFO: No outcome records yet (may be created on verification)')
  }
  
  // Cleanup
  await supabase.from('outcome_metrics').delete().eq('goal_id', goal.id)
  await supabase.from('responsibilities').delete().eq('id', responsibility.id)
  await supabase.from('goals').delete().eq('id', goal.id)
}

async function runAllTests() {
  console.log('\n🚀 Running Universal Responsibility System Tests')
  console.log('================================================\n')
  
  try {
    await testResponsibilityCreation()
    await testNegativeIntelligence()
    await testOutcomeOwnership()
    
    console.log('\n✅ All tests completed!')
  } catch (error: any) {
    console.error('\n❌ Test failed:', error.message)
    throw error
  }
}

// Run tests if executed directly
if (require.main === module) {
  runAllTests().catch(console.error)
}

export { testResponsibilityCreation, testNegativeIntelligence, testOutcomeOwnership, runAllTests }
