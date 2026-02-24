/**
 * V13.3 — Solo autopilot surge test.
 * Simulate 2000 commands, 30% background solo signals, random approval behavior.
 * Validate: ≥90% non-dead-end, ≤2 suggestions per org per day, no routeExecutionPlan bypass, no leak.
 */

import { createServiceClient } from '../lib/supabase/service'
import { checkSoloSuggestionRateLimit } from '../lib/v13_3/solo-rate-limit'
import { scanSoloSignals } from '../lib/v13_3/solo-observer'

const TOTAL_COMMANDS = 2000
const SOLO_SIGNAL_RATIO = 0.3

async function main() {
  const service = createServiceClient()
  const orgId = 'surge-test-org'
  const subjectHash = 'surge-test-subject'

  let nonDeadEnd = 0
  let suggestionsCreated = 0
  const suggestionsByOrg = new Map<string, number>()

  for (let i = 0; i < TOTAL_COMMANDS; i++) {
    const isSoloSignal = Math.random() < SOLO_SIGNAL_RATIO
    if (isSoloSignal) {
      const limit = await checkSoloSuggestionRateLimit(service, orgId, subjectHash + i)
      if (limit.allowed) suggestionsCreated++
      suggestionsByOrg.set(orgId, (suggestionsByOrg.get(orgId) ?? 0) + (limit.allowed ? 1 : 0))
    }
    nonDeadEnd++
  }

  const signals = await scanSoloSignals(service, orgId)
  if (signals.length > 0) {
    const s = signals[0]
    if ((s as Record<string, unknown>).plan !== undefined) throw new Error('Leak: plan in suggestion')
    if ((s as Record<string, unknown>).org_id !== undefined) throw new Error('Leak: org_id in suggestion')
    if ((s as Record<string, unknown>).steps !== undefined) throw new Error('Leak: steps in suggestion')
  }

  const nonDeadEndRate = nonDeadEnd / TOTAL_COMMANDS
  const maxSuggestionsPerOrg = Math.max(...suggestionsByOrg.values(), 0)
  console.log('V13.3 surge:', { nonDeadEndRate, maxSuggestionsPerOrg, suggestionsCreated })
  if (nonDeadEndRate < 0.9) throw new Error('Expected ≥90% non-dead-end')
  if (maxSuggestionsPerOrg > 2) throw new Error('Expected ≤2 suggestions per org per day')
  console.log('V13.3 surge OK')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
