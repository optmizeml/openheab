export const dynamic = 'force-dynamic'
/**
 * Browser Extension Pairing API
 * 
 * Device pairing flow:
 * 1. Extension generates device_id + one-time pairing code
 * 2. User enters code in web UI
 * 3. Server links device_id to identity
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getDefaultIdentity } from '@/lib/executeos/identity/vault'
import crypto from 'crypto'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * POST /api/browser/pair
 * Initiate pairing: Generate pairing code for device
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { deviceId } = body

    if (!deviceId) {
      return NextResponse.json({ error: 'deviceId is required' }, { status: 400 })
    }

    // Get default identity for user
    const identity = await getDefaultIdentity(user.id)
    if (!identity) {
      return NextResponse.json({ error: 'No identity found' }, { status: 404 })
    }

    // Generate pairing code (6-digit code, expires in 10 minutes)
    const pairingCode = crypto.randomInt(100000, 999999).toString()
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes

    // Create or update browser session
    const { data: session, error } = await supabase
      .from('browser_sessions')
      .upsert(
        {
          identity_id: identity.id,
          device_id: deviceId,
          pairing_code: pairingCode,
          pairing_code_expires_at: expiresAt.toISOString(),
          status: 'pending',
        },
        {
          onConflict: 'identity_id,device_id',
        }
      )
      .select()
      .single()

    if (error) {
      console.error('[BrowserPair] Error creating session:', error)
      return NextResponse.json({ error: 'Failed to create pairing session' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      pairingCode,
      expiresAt: expiresAt.toISOString(),
    })
  } catch (error: any) {
    console.error('[BrowserPair] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}

/**
 * PUT /api/browser/pair
 * Complete pairing: Verify pairing code and activate session
 */
export async function PUT(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { deviceId, pairingCode } = body

    if (!deviceId || !pairingCode) {
      return NextResponse.json({ error: 'deviceId and pairingCode are required' }, { status: 400 })
    }

    // Get default identity for user
    const identity = await getDefaultIdentity(user.id)
    if (!identity) {
      return NextResponse.json({ error: 'No identity found' }, { status: 404 })
    }

    // Verify pairing code
    const { data: session, error: fetchError } = await supabase
      .from('browser_sessions')
      .select('*')
      .eq('identity_id', identity.id)
      .eq('device_id', deviceId)
      .eq('pairing_code', pairingCode)
      .eq('status', 'pending')
      .single()

    if (fetchError || !session) {
      return NextResponse.json({ error: 'Invalid or expired pairing code' }, { status: 400 })
    }

    // Check expiration
    const expiresAt = new Date(session.pairing_code_expires_at)
    if (expiresAt < new Date()) {
      return NextResponse.json({ error: 'Pairing code has expired' }, { status: 400 })
    }

    // Activate session
    const { data: activatedSession, error: updateError } = await supabase
      .from('browser_sessions')
      .update({
        status: 'paired',
        last_seen_at: new Date().toISOString(),
      })
      .eq('id', session.id)
      .select()
      .single()

    if (updateError) {
      console.error('[BrowserPair] Error activating session:', updateError)
      return NextResponse.json({ error: 'Failed to activate session' }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      sessionId: activatedSession.id,
      identityId: identity.id,
    })
  } catch (error: any) {
    console.error('[BrowserPair] Error:', error)
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 })
  }
}
