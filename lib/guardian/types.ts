/**
 * PROTOCOL GUARDIAN — Type Definitions
 * Self-auditing subsystem for ExecutionOS protocol integrity.
 */

export type ProtocolStatus = 'healthy' | 'degraded' | 'unsafe' | 'halted'
export type SeverityLevel = 'info' | 'warning' | 'critical' | 'fatal'
export type ProtocolMode = 'normal' | 'degraded' | 'unsafe' | 'halted'
export type GuardianContext = 'cron' | 'deploy' | 'migration'

export interface ProtocolCheckResult {
  name: string
  result: 'pass' | 'fail'
  severity: SeverityLevel
  affected_entities?: Array<{
    type: string
    id: string
    description?: string
  }>
  description: string
  details?: Record<string, unknown>
}

export interface ProtocolIntegrityReport {
  status: ProtocolStatus
  summary: {
    fatal: number
    critical: number
    warning: number
    info: number
  }
  checks: ProtocolCheckResult[]
  recommended_action?: string
  checked_at: string
  created_by_context: GuardianContext
}

export interface SystemProtocolMode {
  mode: ProtocolMode
  reason: string | null
  updated_at: string
}
