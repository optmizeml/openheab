/**
 * Safe Mode Deployment Toggle
 * 
 * When EXECUTION_SAFE_MODE=1:
 * - All destructive actions disabled globally
 * - Only non-destructive allowed
 * - Guardian forced to degraded
 */

import { getSystemProtocolMode, setSystemProtocolMode } from '@/lib/guardian/mode'

const DESTRUCTIVE_ACTION_KEYS = [
  'payment',
  'delete',
  'irreversible_action',
  'transfer',
  'cancel',
  'revoke',
]

/**
 * Check if safe mode is enabled.
 */
export function isSafeModeEnabled(): boolean {
  return process.env.EXECUTION_SAFE_MODE === '1'
}

/**
 * Check if action is destructive.
 */
export function isDestructiveAction(actionKey: string): boolean {
  return DESTRUCTIVE_ACTION_KEYS.some((key) => actionKey.includes(key))
}

/**
 * Check if action is allowed in safe mode.
 */
export function isActionAllowedInSafeMode(actionKey: string): boolean {
  if (!isSafeModeEnabled()) {
    return true
  }

  // Safe mode: only non-destructive actions allowed
  return !isDestructiveAction(actionKey)
}

/**
 * Ensure guardian mode is degraded when safe mode is enabled.
 */
export async function enforceSafeModeGuardian(): Promise<void> {
  if (!isSafeModeEnabled()) {
    return
  }

  const { mode } = await getSystemProtocolMode()
  if (mode !== 'degraded') {
    await setSystemProtocolMode({
      mode: 'degraded',
      reason: 'Safe mode enabled — only non-destructive actions allowed',
    })
  }
}
