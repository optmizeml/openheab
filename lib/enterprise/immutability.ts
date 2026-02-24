/**
 * PHASE 4: Operation History Lock
 * 
 * Runs older than 24h become immutable
 * Prevents editing: proof, messages, verification
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Check if a run is immutable
 */
export async function isRunImmutable(runId: string): Promise<boolean> {
  const supabase = await createClient()
  
  const { data: immutability } = await supabase
    .from('run_immutability')
    .select('is_immutable, immutable_after')
    .eq('run_id', runId)
    .single()
  
  if (!immutability) {
    return false // Not tracked yet, assume mutable
  }
  
  // Check if time has passed
  if (!immutability.is_immutable && immutability.immutable_after) {
    const now = new Date()
    const immutableAfter = new Date(immutability.immutable_after)
    
    if (now >= immutableAfter) {
      // Mark as immutable
      await supabase
        .from('run_immutability')
        .update({ is_immutable: true })
        .eq('run_id', runId)
      
      return true
    }
  }
  
  return immutability.is_immutable || false
}

/**
 * Mark run as completed and schedule immutability (24h after completion)
 */
export async function scheduleRunImmutability(runId: string, completedAt: Date): Promise<void> {
  const supabase = await createClient()
  
  const immutableAfter = new Date(completedAt)
  immutableAfter.setHours(immutableAfter.getHours() + 24)
  
  await supabase
    .from('run_immutability')
    .upsert({
      run_id: runId,
      completed_at: completedAt.toISOString(),
      immutable_after: immutableAfter.toISOString(),
      is_immutable: false,
    })
}

/**
 * Require run to be mutable (throw if immutable)
 */
export async function requireRunMutable(runId: string, action: string): Promise<void> {
  const immutable = await isRunImmutable(runId)
  if (immutable) {
    throw new Error(`Cannot ${action}: Run is immutable (24h lock)`)
  }
}
