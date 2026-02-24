/**
 * DEV HARNESS — Trigger Delegation
 * 
 * Creates a delegation intent and runs the cron endpoint.
 * DEV ONLY — DO NOT USE IN PRODUCTION
 */

import { createClient } from '@/lib/supabase/server'

async function triggerDelegation() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('This script is for development only')
  }

  const supabase = await createClient()
  const orgId = process.argv[2]
  const systemName = process.argv[3] || 'jira'
  const workflowName = process.argv[4] || `vendor/${systemName}-close-ticket`

  if (!orgId) {
    console.error('Usage: tsx scripts/dev/trigger-delegation.ts <orgId> [systemName] [workflowName]')
    process.exit(1)
  }

  // Create delegation intent
  const trackingId = `del-${Date.now()}`
  const { data: intent, error } = await supabase
    .from('delegation_intents')
    .insert({
      tracking_id: trackingId,
      organization_id: orgId,
      external_system: systemName,
      workflow_name: workflowName,
      subject_type: 'ticket',
      subject_fingerprint: `test-ticket-${Date.now()}`,
      intended_action: 'close_ticket_confirmed',
      status: 'accepted',
      metadata: {
        issueKey: 'TEST-123',
        ticketId: '12345',
      },
    })
    .select('id')
    .single()

  if (error || !intent) {
    console.error('Failed to create delegation intent:', error)
    process.exit(1)
  }

  console.log(`✅ Created delegation intent: ${trackingId}`)
  console.log(`   Intent ID: ${intent.id}`)
  console.log(`   Run cron: GET /api/cron/delegated-execution`)
  console.log(`   Or call processOneDelegatedIntent('${trackingId}')`)
}

triggerDelegation().catch(console.error)
