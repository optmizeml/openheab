/**
 * PROTOCOL GUARDIAN — System Protocol Mode Management
 * Manages the current protocol safety mode (normal | degraded | unsafe | halted).
 */

import { createClient } from '@/lib/supabase/server'
import type { ProtocolMode } from './types'

/**
 * Get current system protocol mode.
 */
export async function getSystemProtocolMode(): Promise<{
  mode: ProtocolMode
  reason: string | null
  updated_at: string
}> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('system_protocol_mode')
    .select('mode, reason, updated_at')
    .eq('id', 'singleton')
    .single()
  
  if (!data) {
    // Initialize if missing
    await supabase.from('system_protocol_mode').insert({
      id: 'singleton',
      mode: 'normal',
      reason: 'Initial state',
    })
    return {
      mode: 'normal',
      reason: 'Initial state',
      updated_at: new Date().toISOString(),
    }
  }
  
  return {
    mode: (data as any).mode as ProtocolMode,
    reason: (data as any).reason,
    updated_at: (data as any).updated_at,
  }
}

/**
 * Update system protocol mode.
 * This is the authoritative way to change protocol safety state.
 */
export async function setSystemProtocolMode(params: {
  mode: ProtocolMode
  reason: string
}): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('system_protocol_mode')
    .update({
      mode: params.mode,
      reason: params.reason,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 'singleton')
}

/**
 * Check if system is in halted mode.
 */
export async function isSystemHalted(): Promise<boolean> {
  const { mode } = await getSystemProtocolMode()
  return mode === 'halted'
}

/**
 * Check if system is in unsafe mode.
 */
export async function isSystemUnsafe(): Promise<boolean> {
  const { mode } = await getSystemProtocolMode()
  return mode === 'unsafe' || mode === 'halted'
}
