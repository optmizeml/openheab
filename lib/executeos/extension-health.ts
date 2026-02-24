/**
 * Extension Health Checks
 * 
 * PHASE 3: Heartbeat, reconnect, last seen timestamp
 */

import { createClient } from '@/lib/supabase/server'

export interface ExtensionHealth {
  connected: boolean
  lastSeen?: string
  sessionId?: string
  heartbeatInterval?: number
  needsReconnect?: boolean
}

/**
 * Check extension health
 */
export async function checkExtensionHealth(userId: string): Promise<ExtensionHealth> {
  const supabase = await createClient()
  
  try {
    const { data: session, error } = await supabase
      .from('extension_sessions')
      .select('*')
      .eq('user_id', userId)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .single()
    
    if (error || !session) {
      return {
        connected: false,
        needsReconnect: true,
      }
    }
    
    // Check last heartbeat (should be within last 30 seconds)
    const lastHeartbeat = session.last_heartbeat ? new Date(session.last_heartbeat) : null
    const now = new Date()
    const timeSinceHeartbeat = lastHeartbeat ? now.getTime() - lastHeartbeat.getTime() : Infinity
    
    // If no heartbeat in 30 seconds, consider disconnected
    const isConnected = timeSinceHeartbeat < 30000
    
    return {
      connected: isConnected,
      lastSeen: lastHeartbeat?.toISOString(),
      sessionId: session.session_id,
      heartbeatInterval: timeSinceHeartbeat,
      needsReconnect: !isConnected,
    }
  } catch (error: any) {
    console.error('Failed to check extension health:', error)
    return {
      connected: false,
      needsReconnect: true,
    }
  }
}

/**
 * Record heartbeat from extension
 */
export async function recordHeartbeat(userId: string, sessionId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('extension_sessions')
    .update({
      last_heartbeat: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('session_id', sessionId)
}

/**
 * Get last seen timestamp for UI
 */
export async function getLastSeen(userId: string): Promise<string | null> {
  const health = await checkExtensionHealth(userId)
  return health.lastSeen || null
}
