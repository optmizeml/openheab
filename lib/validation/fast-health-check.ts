/**
 * Fast Health Check
 * 
 * Non-blocking health checks with hard timeouts
 * Must respond within 1s normally, 2s worst-case
 */

import { createClient } from '@/lib/supabase/server'
import { validateEnv } from '@/lib/env'

export interface HealthCheckResult {
  name: string
  status: 'ok' | 'degraded' | 'fail'
  duration: number
  error?: string
  details?: any
}

const MAX_CHECK_TIME = 1500 // 1.5 seconds per check
const TOTAL_TIMEOUT = 2000 // 2 seconds total

/**
 * Run check with timeout
 */
async function runCheckWithTimeout<T>(
  name: string,
  checkFn: () => Promise<T>,
  timeoutMs: number = MAX_CHECK_TIME
): Promise<HealthCheckResult> {
  const startTime = Date.now()
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const result = await Promise.race([
      checkFn(),
      new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => {
          reject(new Error(`Timeout after ${timeoutMs}ms`))
        })
      }),
    ])

    clearTimeout(timeoutId)
    const duration = Date.now() - startTime

    return {
      name,
      status: 'ok',
      duration,
      details: result,
    }
  } catch (error: any) {
    clearTimeout(timeoutId)
    const duration = Date.now() - startTime

    // Timeout = degraded, other errors = fail
    const status = error.message?.includes('Timeout') ? 'degraded' : 'fail'

    if (process.env.NODE_ENV === 'development') {
      console.warn(`[Health Check] ${name} ${status}:`, error.message)
    }

    return {
      name,
      status,
      duration,
      error: error.message,
    }
  }
}

/**
 * Fast database check (connection only)
 */
async function checkDatabaseFast(): Promise<{ connected: boolean }> {
  const supabase = await createClient()
  
  // Simple connection test - just try to query a system table
  const { error } = await supabase
    .from('goals')
    .select('id')
    .limit(1)

  return {
    connected: !error || error.code !== 'PGRST116', // Not "table doesn't exist"
  }
}

/**
 * Fast environment check (synchronous)
 * Uses the improved env validation from lib/env.ts
 */
function checkEnvironmentFast(): { valid: boolean; missing: string[]; errors: string[]; warnings: string[] } {
  const result = validateEnv()
  
  return {
    valid: result.valid,
    missing: result.missing,
    errors: result.errors || [],
    warnings: result.warnings || [],
  }
}

/**
 * Fast OpenAI check (non-blocking)
 */
async function checkOpenAIFast(): Promise<{ available: boolean }> {
  // Don't actually call OpenAI - just check if key exists
  // Real OpenAI check would be too slow for health check
  return {
    available: !!process.env.OPENAI_API_KEY,
  }
}

/**
 * Fast connector check (non-blocking)
 */
function checkConnectorsFast(): { configured: number; total: number } {
  const connectors = [
    { id: 'google', needs: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] },
    { id: 'slack', needs: ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET'] },
    { id: 'notion', needs: ['NOTION_CLIENT_ID', 'NOTION_CLIENT_SECRET'] },
  ]

  const configured = connectors.filter(c => 
    c.needs.every(envVar => !!process.env[envVar])
  ).length

  return {
    configured,
    total: connectors.length,
  }
}

/**
 * Run all health checks with timeouts
 */
export async function runFastHealthChecks(): Promise<{
  status: 'ok' | 'degraded' | 'fail'
  checks: HealthCheckResult[]
  totalDuration: number
}> {
  const startTime = Date.now()
  const checks: HealthCheckResult[] = []

  // Critical checks (must pass)
  const envCheckResult = checkEnvironmentFast()
  const envCheck: HealthCheckResult = {
    name: 'environment',
    status: envCheckResult.valid ? 'ok' : 'fail',
    duration: 0, // Synchronous, no duration
    ...(envCheckResult.missing.length > 0 && {
      error: `Missing: ${envCheckResult.missing.join(', ')}`,
    }),
    ...(envCheckResult.errors.length > 0 && {
      error: envCheckResult.errors.join('; '),
    }),
    ...(envCheckResult.warnings.length > 0 && {
      details: { warnings: envCheckResult.warnings },
    }),
  }
  checks.push(envCheck)

  // Database check (critical but can timeout)
  const dbCheck = await runCheckWithTimeout(
    'database',
    async () => checkDatabaseFast(),
    MAX_CHECK_TIME
  )
  checks.push(dbCheck)

  // Non-critical checks (can fail without blocking)
  const openAICheck = await runCheckWithTimeout(
    'openai',
    async () => checkOpenAIFast(),
    200 // Fast, no network call
  )
  checks.push(openAICheck)

  const connectorCheck = await runCheckWithTimeout(
    'connectors',
    async () => checkConnectorsFast(),
    100 // Very fast, synchronous
  )
  checks.push(connectorCheck)

  const totalDuration = Date.now() - startTime

  // Determine overall status
  const hasFail = checks.some(c => c.status === 'fail')
  const hasDegraded = checks.some(c => c.status === 'degraded')
  
  let status: 'ok' | 'degraded' | 'fail' = 'ok'
  if (hasFail) {
    status = 'fail'
  } else if (hasDegraded) {
    status = 'degraded'
  }

  // Fail if critical checks failed
  if (envCheck.status === 'fail' || dbCheck.status === 'fail') {
    status = 'fail'
  }

  return {
    status,
    checks,
    totalDuration,
  }
}
