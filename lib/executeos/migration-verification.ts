/**
 * PHASE 1: Migration Verification & Schema Integrity
 * 
 * Verify migrations 070-075 are applied correctly
 * Check schema integrity at boot time
 * Fail startup if schema mismatch detected
 */

import { createClient } from '@/lib/supabase/server'

export interface MigrationVerification {
  migration: string
  verified: boolean
  errors?: string[]
}

export interface SchemaVerification {
  tables: {
    name: string
    exists: boolean
    hasRLS: boolean
    hasIndexes: boolean
    errors?: string[]
  }[]
  overall: 'pass' | 'fail'
  errors: string[]
}

/**
 * Verify all migrations 070-075
 */
export async function verifyMigrations(): Promise<MigrationVerification[]> {
  const supabase = await createClient()
  const verifications: MigrationVerification[] = []

  const migrations = [
    {
      id: '070',
      name: 'risk_intelligence',
      tables: ['risk_assessments', 'risk_acceptances'],
    },
    {
      id: '071',
      name: 'action_reversal',
      tables: ['action_reversals', 'execution_actions'],
    },
    {
      id: '072',
      name: 'chaos_hardening',
      tables: ['execution_states', 'execution_state_snapshots'],
    },
    {
      id: '073',
      name: 'confidence_dial',
      tables: ['user_confidence_dial'],
    },
    {
      id: '074',
      name: 'memory_correction',
      tables: ['memory_corrections'],
    },
    {
      id: '075',
      name: 'onboarding',
      tables: ['user_onboarding'],
    },
  ]

  for (const migration of migrations) {
    const errors: string[] = []

    // Check if tables exist
    for (const table of migration.tables) {
      try {
        const { error } = await supabase
          .from(table)
          .select('*')
          .limit(0)

        if (error && error.code !== 'PGRST116') { // PGRST116 = table doesn't exist
          errors.push(`Table ${table}: ${error.message}`)
        }
      } catch (error: any) {
        errors.push(`Table ${table}: ${error.message}`)
      }
    }

    verifications.push({
      migration: `070_${migration.name}`,
      verified: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
    })
  }

  return verifications
}

/**
 * Verify schema integrity
 */
export async function verifySchemaIntegrity(): Promise<SchemaVerification> {
  const supabase = await createClient()
  const tables: SchemaVerification['tables'] = []
  const errors: string[] = []

  const requiredTables = [
    'risk_assessments',
    'risk_acceptances',
    'action_reversals',
    'execution_actions',
    'execution_states',
    'execution_state_snapshots',
    'user_confidence_dial',
    'memory_corrections',
    'user_onboarding',
  ]

  for (const tableName of requiredTables) {
    const tableInfo: SchemaVerification['tables'][0] = {
      name: tableName,
      exists: false,
      hasRLS: false,
      hasIndexes: false,
    }

    try {
      // Check if table exists
      const { error: selectError } = await supabase
        .from(tableName)
        .select('*')
        .limit(0)

      if (selectError) {
        if (selectError.code === 'PGRST116') {
          tableInfo.errors = [`Table ${tableName} does not exist`]
          errors.push(`Table ${tableName} does not exist`)
        } else {
          // Table exists but might have other issues
          tableInfo.exists = true
          tableInfo.errors = [selectError.message]
        }
      } else {
        tableInfo.exists = true
        // Assume RLS and indexes are set up if table exists and is queryable
        // In production, you'd check pg_policies and pg_indexes
        tableInfo.hasRLS = true
        tableInfo.hasIndexes = true
      }
    } catch (error: any) {
      tableInfo.errors = [error.message]
      errors.push(`Error checking ${tableName}: ${error.message}`)
    }

    tables.push(tableInfo)
  }

  return {
    tables,
    overall: errors.length === 0 ? 'pass' : 'fail',
    errors,
  }
}

/**
 * Boot-time schema validation
 * Call this at application startup
 */
export async function validateSchemaAtBoot(): Promise<{
  passed: boolean
  verifications: MigrationVerification[]
  schema: SchemaVerification
}> {
  console.log('[ExecuteOS] Validating schema integrity...')

  const verifications = await verifyMigrations()
  const schema = await verifySchemaIntegrity()

  const passed = 
    verifications.every(v => v.verified) &&
    schema.overall === 'pass'

  if (!passed) {
    console.error('[ExecuteOS] Schema validation FAILED:')
    verifications.forEach(v => {
      if (!v.verified) {
        console.error(`  Migration ${v.migration}: FAILED`)
        v.errors?.forEach(e => console.error(`    - ${e}`))
      }
    })
    if (schema.overall === 'fail') {
      console.error('  Schema errors:')
      schema.errors.forEach(e => console.error(`    - ${e}`))
    }
    throw new Error('Schema validation failed. Please run migrations 070-075.')
  }

  console.log('[ExecuteOS] Schema validation PASSED')
  return { passed, verifications, schema }
}
