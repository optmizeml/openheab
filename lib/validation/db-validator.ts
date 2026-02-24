/**
 * Database Validator
 * 
 * Validates required tables and RLS policies exist
 */

import { createClient } from '@/lib/supabase/server'

export interface DBValidationResult {
  valid: boolean
  missingTables: string[]
  missingRLS: string[]
  errors: string[]
}

const REQUIRED_TABLES = [
  // Core
  'users',
  'goals',
  'execution_runs',
  'execution_steps',
  'conversation_turns',
  'events',
  
  // Connectors
  'oauth_connections',
  'api_key_connections',
  'connector_proofs',
  'connector_status',
  
  // Proof & Compliance
  'action_approvals',
  'proof_bundles',
  'user_compliance',
  
  // Intelligence
  'user_calibration',
  'learned_rules',
  'user_feedback',
  
  // Beta
  'beta_interactions',
  'beta_telemetry',
]

export async function validateDatabase(timeoutMs: number = 5000): Promise<DBValidationResult> {
  const missingTables: string[] = []
  const missingRLS: string[] = []
  const errors: string[] = []

  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const supabase = await createClient()

    // Check tables exist (with timeout)
    for (const table of REQUIRED_TABLES) {
      if (controller.signal.aborted) {
        errors.push(`Database validation timeout after ${timeoutMs}ms`)
        break
      }

      try {
        const { data, error } = await Promise.race([
          supabase.from(table).select('*').limit(0),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener('abort', () => {
              reject(new Error('Timeout'))
            })
          }),
        ]) as any

        if (error) {
          if (error.code === '42P01') {
            // Table does not exist
            missingTables.push(table)
            errors.push(`Table does not exist: ${table}`)
          } else {
            errors.push(`Error checking table ${table}: ${error.message}`)
          }
        }
      } catch (checkError: any) {
        if (checkError.message === 'Timeout') {
          errors.push(`Table check timeout for ${table}`)
          break
        }
        throw checkError
      }
    }

    // Check RLS is enabled on critical tables (skip if already timed out)
    if (!controller.signal.aborted) {
      const criticalTables = [
        'users',
        'goals',
        'execution_runs',
        'oauth_connections',
        'api_key_connections',
        'connector_proofs',
        'action_approvals',
        'proof_bundles',
      ]

      for (const table of criticalTables) {
        if (controller.signal.aborted) break

        try {
          const { data, error } = await Promise.race([
            supabase.rpc('check_rls_enabled', { table_name: table }),
            new Promise<never>((_, reject) => {
              controller.signal.addEventListener('abort', () => {
                reject(new Error('Timeout'))
              })
            }),
          ]) as any
          
          // If RPC doesn't exist, try direct query
          if (error) {
            // Try alternative: query pg_policies
            const { data: policies, error: policyError } = await supabase
              .from('pg_policies')
              .select('*')
              .eq('tablename', table)
              .limit(1)

            if (policyError || !policies || policies.length === 0) {
              missingRLS.push(table)
              errors.push(`RLS not enabled or no policies found for: ${table}`)
            }
          }
        } catch (rlsError: any) {
          if (rlsError.message === 'Timeout') {
            errors.push(`RLS check timeout for ${table}`)
            break
          }
        }
      }
    }
  } catch (error: any) {
    errors.push(`Database validation failed: ${error.message}`)
  } finally {
    clearTimeout(timeoutId)
  }

  return {
    valid: errors.length === 0,
    missingTables,
    missingRLS,
    errors,
  }
}

export async function getDBStatusSummary(): Promise<{
  tables: { total: number; missing: number }
  rls: { enabled: number; missing: number }
  status: 'ok' | 'missing'
}> {
  const result = await validateDatabase()

  return {
    tables: {
      total: REQUIRED_TABLES.length,
      missing: result.missingTables.length,
    },
    rls: {
      enabled: REQUIRED_TABLES.length - result.missingRLS.length,
      missing: result.missingRLS.length,
    },
    status: result.valid ? 'ok' : 'missing',
  }
}
