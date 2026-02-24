/**
 * Runtime Node — Types
 */

import type { BrowserActionPlan } from '@/lib/sidecar/types'

export interface RuntimeQueueItem {
  id: string
  orgId: string
  subjectType: string
  subjectFingerprint: string
  planHash: string
  planJson: BrowserActionPlan
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
  attempts: number
  maxAttempts: number
  nextRetryAt: string | null
  lastErrorCode: string | null
  executionEventId: string | null
  createdAt: string
  updatedAt: string
}

export interface EnqueuePlanRequest {
  orgId: string
  subjectType: string
  subjectFingerprint: string
  plan: BrowserActionPlan
  executionEventId?: string
}

export interface ReportResultRequest {
  subjectType: string
  subjectFingerprint: string
  state: string
  proofHash?: string
  executionEventId?: string
  manualLoginRequired?: boolean
}

export interface RuntimeConfig {
  port: number
  baseUrl: string
  deviceToken?: string
  browserProfilePath?: string
  dbPath: string
}
