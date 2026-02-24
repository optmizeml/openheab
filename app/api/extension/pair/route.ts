export const dynamic = 'force-dynamic'
/**
 * Extension Pairing Endpoint
 * 
 * Pairs Chrome extension with user account
 * Returns session token for WebSocket connection
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { v4 as uuidv4 } from 'uuid'
import { generatePairingCode, verifyPairingCode } from '@/lib/executeos/local-operator-prod'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * PHASE 2: Enhanced Extension Pairing Endpoint
 * 
 * Supports two pairing methods:
 * 1. QR/code pairing: Generate pairing code, user enters code in extension
 * 2. Direct pairing: userId + deviceId (backward compatible)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { userId, deviceId, code, pairingMethod } = body
    
    // PHASE 2: QR/code pairing flow
    if (pairingMethod === 'code' && userId) {
      // Generate pairing code
      const pairingCode = await generatePairingCode(userId)
      return NextResponse.json({
        success: true,
        code: pairingCode.code,
        qrCode: pairingCode.qrCode,
        expiresAt: pairingCode.expiresAt,
      })
    }
    
    // PHASE 2: Verify pairing code
    if (pairingMethod === 'verify' && code && deviceId) {
      const verification = await verifyPairingCode(code, deviceId)
      if (!verification.success) {
        return NextResponse.json(
          { error: verification.error },
          { status: 400 }
        )
      }
      
      return NextResponse.json({
        success: true,
        userId: verification.userId,
        sessionId: verification.sessionId,
      })
    }
    
    // Backward compatible: Direct pairing
    if (!userId || !deviceId) {
      return NextResponse.json(
        { error: 'userId and deviceId required (or code for QR pairing)' },
        { status: 400 }
      )
    }
    
    const supabase = await createClient()
    
    // Verify user exists
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id')
      .eq('id', userId)
      .single()
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Invalid user' },
        { status: 401 }
      )
    }
    
    // Create or update extension session
    const sessionId = uuidv4()
    const expiresAt = new Date()
    expiresAt.setHours(expiresAt.getHours() + 24) // 24 hour expiry
    
    const { error: sessionError } = await supabase
      .from('extension_sessions')
      .upsert({
        user_id: userId,
        device_id: deviceId,
        session_id: sessionId,
        expires_at: expiresAt.toISOString(),
        created_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,device_id',
      })
    
    if (sessionError) {
      console.error('Failed to create extension session:', sessionError)
      return NextResponse.json(
        { error: 'Failed to create session' },
        { status: 500 }
      )
    }
    
    return NextResponse.json({
      success: true,
      sessionId,
      expiresAt: expiresAt.toISOString(),
    })
  } catch (error: any) {
    console.error('Extension pairing failed:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
