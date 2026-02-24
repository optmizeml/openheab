export const dynamic = 'force-dynamic'
/**
 * PHASE 11: Kill Switch API
 * 
 * Emergency endpoint to disable execution or entire system
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS: RouteClassification = 'INTERNAL_UI'

const KILL_SWITCH_SECRET = process.env.KILL_SWITCH_SECRET || 'change-me-in-production'

/**
 * POST /api/admin/kill-switch
 * 
 * Enable or disable kill switch
 * 
 * Body: {
 *   enabled: boolean
 *   reason?: string
 * }
 */
export async function POST(request: NextRequest) {
  try {
    // Verify authorization
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    const token = authHeader.substring(7)
    if (token !== KILL_SWITCH_SECRET) {
      return NextResponse.json(
        { error: 'Invalid token' },
        { status: 403 }
      )
    }
    
    const body = await request.json()
    const { enabled, reason } = body
    
    if (typeof enabled !== 'boolean') {
      return NextResponse.json(
        { error: 'enabled must be a boolean' },
        { status: 400 }
      )
    }
    
    const supabase = await createClient()
    
    // Store kill switch state in database
    await supabase
      .from('system_settings')
      .upsert({
        key: 'kill_switch_enabled',
        value: enabled,
        metadata: {
          reason: reason || 'No reason provided',
          updated_at: new Date().toISOString(),
          updated_by: 'admin_api',
        },
      }, {
        onConflict: 'key',
      })
    
    // Also set environment variable (for immediate effect)
    // Note: This requires redeployment in Vercel
    // For immediate effect, we rely on database check
    
    return NextResponse.json({
      success: true,
      enabled,
      reason: reason || 'No reason provided',
      message: enabled
        ? 'Kill switch ENABLED - System execution disabled'
        : 'Kill switch DISABLED - System execution enabled',
      note: 'For immediate effect, also update EXECUTION_ENABLED environment variable and redeploy',
    })
  } catch (error: any) {
    console.error('Kill switch error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/admin/kill-switch
 * 
 * Get current kill switch status
 */
export async function GET(request: NextRequest) {
  try {
    // Verify authorization
    const authHeader = request.headers.get('authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    const token = authHeader.substring(7)
    if (token !== KILL_SWITCH_SECRET) {
      return NextResponse.json(
        { error: 'Invalid token' },
        { status: 403 }
      )
    }
    
    const supabase = await createClient()
    
    const { data: setting } = await supabase
      .from('system_settings')
      .select('*')
      .eq('key', 'kill_switch_enabled')
      .single()
    
    const enabled = setting?.value === true || setting?.value === 'true'
    
    return NextResponse.json({
      enabled,
      metadata: setting?.metadata || {},
      environment: {
        EXECUTION_ENABLED: process.env.EXECUTION_ENABLED || 'not set',
      },
    })
  } catch (error: any) {
    console.error('Kill switch status error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
