'use client'

/**
 * Component to track events on mount
 */

import { useEffect } from 'react'
import { trackClientEvent } from '@/lib/analytics/client'
import { type UserEventType } from '@/lib/analytics/types'

interface TrackOnMountProps {
  event: UserEventType
  userId?: string
  metadata?: Record<string, unknown>
}

export function TrackOnMount({ event, userId, metadata }: TrackOnMountProps) {
  useEffect(() => {
    trackClientEvent(event, userId, metadata)
  }, [event, userId]) // eslint-disable-line react-hooks/exhaustive-deps
  
  return null
}
