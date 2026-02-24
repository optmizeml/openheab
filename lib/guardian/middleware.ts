/**
 * PROTOCOL GUARDIAN — Middleware Enforcement
 * Checks system protocol mode before allowing authority operations.
 */

import { NextResponse } from 'next/server'
import { getSystemProtocolMode } from './mode'
import { buildDDLHeaders } from '@/lib/ddl/behavior-headers'

/**
 * Check protocol mode and return error response if halted.
 * Returns null if OK to proceed.
 */
export async function checkProtocolGuardian(): Promise<NextResponse | null> {
  const { mode, reason } = await getSystemProtocolMode()
  
  if (mode === 'halted') {
    return NextResponse.json(
      {
        error: 'Protocol Guardian: System halted',
        reason,
        message: 'ExecutionOS protocol integrity violations detected. System is halted until violations are resolved.',
      },
      {
        status: 503,
        headers: {
          'X-ExecutionOS-Protocol-Status': 'halted',
          'X-ExecutionOS-Protocol-Reason': reason ?? 'Unknown',
          ...buildDDLHeaders({ present: true }),
        },
      }
    )
  }
  
  return null
}

/**
 * Apply protocol mode restrictions to response.
 * Modifies response body and headers based on mode.
 */
export function applyProtocolModeRestrictions(responseBody: Record<string, unknown>, mode: 'normal' | 'degraded' | 'unsafe' | 'halted'): void {
  if (mode === 'unsafe' || mode === 'halted') {
    // Disable fast path, assumptions, and must_rely
    responseBody.fast_path_allowed = false
    responseBody.assumed_state = false
    if (responseBody.reliance_level === 'must_rely') {
      responseBody.reliance_level = 'safe_to_rely' // Downgrade
    }
  }
  
  if (mode === 'degraded') {
    // Remove reliance guarantees
    if (responseBody.reliance_level === 'must_rely') {
      responseBody.reliance_level = 'safe_to_rely'
    }
    // Reduce confidence
    if (typeof responseBody.confidence === 'number') {
      responseBody.confidence = Math.max(0.5, (responseBody.confidence as number) * 0.9)
    }
  }
}
