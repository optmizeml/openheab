export const dynamic = 'force-dynamic'
/**
 * PHASE 7: Developer API Access
 * 
 * API key management for developer tier
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import crypto from 'crypto'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

/**
 * Create API key for user
 */
export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // Check if user has developer tier
    const { data: subscription } = await supabase
      .from('user_subscriptions')
      .select('plan_id')
      .eq('user_id', user.id)
      .single()

    const planTier = (subscription?.plan_id?.toUpperCase() || 'FREE') as string
    if (planTier !== 'ELITE' && planTier !== 'ENTERPRISE') {
      return NextResponse.json(
        { error: 'API access requires ELITE or ENTERPRISE plan' },
        { status: 403 }
      )
    }

    // Generate API key
    const apiKey = `exos_${crypto.randomBytes(32).toString('hex')}`
    const hashedKey = crypto.createHash('sha256').update(apiKey).digest('hex')

    // Store hashed key
    const { data, error } = await supabase
      .from('api_keys')
      .insert({
        user_id: user.id,
        key_hash: hashedKey,
        name: `API Key ${new Date().toISOString()}`,
        last_used_at: null,
      })
      .select('id, name, created_at')
      .single()

    if (error) {
      return NextResponse.json(
        { error: `Failed to create API key: ${error.message}` },
        { status: 500 }
      )
    }

    // Return API key (only shown once)
    return NextResponse.json({
      apiKey, // Only returned on creation
      keyId: data.id,
      name: data.name,
      createdAt: data.created_at,
      warning: 'Store this API key securely. It will not be shown again.',
    })
  } catch (error: any) {
    console.error('API key creation error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * List API keys for user
 */
export async function GET(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: keys, error } = await supabase
      .from('api_keys')
      .select('id, name, created_at, last_used_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    if (error) {
      return NextResponse.json(
        { error: `Failed to get API keys: ${error.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({ keys: keys || [] })
  } catch (error: any) {
    console.error('API key list error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}

/**
 * Delete API key
 */
export async function DELETE(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const keyId = searchParams.get('keyId')

    if (!keyId) {
      return NextResponse.json({ error: 'keyId required' }, { status: 400 })
    }

    const { error } = await supabase
      .from('api_keys')
      .delete()
      .eq('id', keyId)
      .eq('user_id', user.id)

    if (error) {
      return NextResponse.json(
        { error: `Failed to delete API key: ${error.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('API key deletion error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}
