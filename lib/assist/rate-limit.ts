/**
 * V14 — Assist Mode: per-device / per-IP rate limiting
 */

import { createServiceClient } from '@/lib/supabase/service'

const WINDOW_MINUTES = 1
const MAX_PER_DEVICE = 30
const MAX_PER_IP = 60

export function getClientIP(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip')?.trim() ?? null
}

export async function checkAssistRateLimit(
  request: Request,
  deviceId: string | null,
  endpoint: string
): Promise<{ allowed: boolean; retryAfterSeconds?: number }> {
  const ip = getClientIP(request)
  const supabase = createServiceClient()

  if (deviceId) {
    const { data: recent } = await supabase
      .from('assist_events')
      .select('id')
      .eq('device_id', deviceId)
      .gte('created_at', new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString())
    const count = recent?.length ?? 0
    if (count >= MAX_PER_DEVICE) {
      return { allowed: false, retryAfterSeconds: 60 }
    }
  }

  return { allowed: true }
}
