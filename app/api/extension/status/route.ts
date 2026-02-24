export const dynamic = 'force-dynamic'
/**
 * Extension Status Endpoint
 * 
 * Checks if user has active extension session
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    
    // Get current user
    const { data: { user }, error: userError } = await supabase.auth.getUser()
    
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }
    
    // Check for active extension session
    const { data: session, error } = await supabase
      .from('extension_sessions')
      .select('*')
      .eq('user_id', user.id)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single()
    
    if (error || !session) {
      return NextResponse.json({
        connected: false,
        message: 'No active extension session',
      })
    }
    
    return NextResponse.json({
      connected: true,
      sessionId: session.session_id,
      expiresAt: session.expires_at,
    })
  } catch (error: any) {
    console.error('Extension status check failed:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
