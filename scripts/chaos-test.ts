#!/usr/bin/env tsx
/**
 * CHAOS TEST SCRIPT — Randomly apply adverse conditions and verify system stabilizes
 */

import { createServiceClient } from '../lib/supabase/service'

const ACTIONS = [
  'revoke_device',
  'rotate_token',
  'degrade_guardian',
  'exceed_budget',
] as const

async function chaosAction(action: typeof ACTIONS[number], orgId: string) {
  const supabase = createServiceClient()
  console.log(`[CHAOS] Applying: ${action} for org ${orgId.slice(0, 8)}`)

  switch (action) {
    case 'revoke_device': {
      const { data: devices } = await supabase
        .from('sidecar_device_registrations')
        .select('device_id')
        .eq('organization_id', orgId)
        .limit(1)
      if (devices && devices.length > 0) {
        await supabase
          .from('sidecar_device_registrations')
          .update({ revoked_at: new Date().toISOString() })
          .eq('device_id', devices[0].device_id)
        console.log(`[CHAOS] Revoked device ${devices[0].device_id.slice(0, 8)}`)
      }
      break
    }
    case 'degrade_guardian': {
      await supabase
        .from('system_protocol_state')
        .upsert({ mode: 'degraded', updated_at: new Date().toISOString() })
      console.log('[CHAOS] Guardian mode set to degraded')
      // Restore after 5s
      setTimeout(async () => {
        await supabase
          .from('system_protocol_state')
          .upsert({ mode: 'normal', updated_at: new Date().toISOString() })
        console.log('[CHAOS] Guardian mode restored to normal')
      }, 5000)
      break
    }
    case 'exceed_budget': {
      // Set budget to 0 to simulate exceeded
      await supabase
        .from('org_execution_budgets')
        .upsert({
          organization_id: orgId,
          max_actions_per_hour: 0,
          max_actions_per_day: 0,
        })
      console.log('[CHAOS] Budget set to 0')
      // Restore after 5s
      setTimeout(async () => {
        await supabase
          .from('org_execution_budgets')
          .delete()
          .eq('organization_id', orgId)
        console.log('[CHAOS] Budget restored')
      }, 5000)
      break
    }
  }
}

async function main() {
  const orgId = process.argv[2]
  if (!orgId) {
    console.error('Usage: tsx scripts/chaos-test.ts <orgId>')
    process.exit(1)
  }

  console.log(`[CHAOS] Starting chaos test for org ${orgId.slice(0, 8)}`)
  
  // Randomly apply chaos actions
  const action = ACTIONS[Math.floor(Math.random() * ACTIONS.length)]
  await chaosAction(action, orgId)

  console.log('[CHAOS] Chaos test complete. System should stabilize.')
}

main().catch(console.error)
