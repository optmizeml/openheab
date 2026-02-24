/**
 * PROTOCOL GUARDIAN — CHECK 9: Prediction Safety Guarantee
 * If rolling_accuracy < 95% for any subject_type
 * → disable safe_to_prepare globally
 * → guardian unsafe mode
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolCheckResult } from '../types'
import { setSystemProtocolMode } from '../mode'

export async function checkPredictionSafety(): Promise<ProtocolCheckResult> {
  const supabase = await createClient()
  
  // Get all organization accuracies
  const { data: accuracies } = await supabase
    .from('organization_expectation_accuracy')
    .select('organization_id, rolling_accuracy, last_7d, last_30d, total_expectations')
    .gt('total_expectations', 10) // Only check orgs with significant history
  
  if (!accuracies || accuracies.length === 0) {
    return {
      name: 'prediction_safety',
      result: 'pass',
      severity: 'info',
      description: 'No organization accuracy data found to check',
    }
  }
  
  const violations: Array<{ type: string; id: string; description: string }> = []
  let lowestAccuracy = 1.0
  
  for (const accuracy of accuracies) {
    const acc = accuracy as any
    const rolling = parseFloat(acc.rolling_accuracy ?? 1.0)
    const last7d = parseFloat(acc.last_7d ?? 1.0)
    
    // Check if accuracy is below threshold
    if (rolling < 0.95 || last7d < 0.95) {
      lowestAccuracy = Math.min(lowestAccuracy, rolling, last7d)
      
      violations.push({
        type: 'organization',
        id: acc.organization_id,
        description: `Organization ${acc.organization_id} has low prediction accuracy: rolling=${(rolling * 100).toFixed(1)}%, 7d=${(last7d * 100).toFixed(1)}%`,
      })
    }
  }
  
  if (violations.length > 0) {
    // Disable safe_to_prepare globally
    // This is done by setting a flag in system_protocol_mode or guardian mode
    
    await setSystemProtocolMode({
      mode: 'unsafe',
      reason: `Prediction safety violated: ${violations.length} organization(s) below 95% accuracy threshold`,
    })
    
    return {
      name: 'prediction_safety',
      result: 'fail',
      severity: 'fatal',
      affected_entities: violations,
      description: `Found ${violations.length} organization(s) with prediction accuracy < 95%. safe_to_prepare disabled globally.`,
      details: {
        violation_count: violations.length,
        lowest_accuracy: lowestAccuracy,
        threshold: 0.95,
      },
    }
  }
  
  return {
    name: 'prediction_safety',
    result: 'pass',
    severity: 'info',
    description: 'All organizations meet prediction accuracy threshold (≥95%)',
  }
}
