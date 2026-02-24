/**
 * Boot-Time Validator
 * 
 * Validates environment and database at application startup
 */

import { validateEnvironment, getEnvStatusSummary } from './env-validator'
import { validateDatabase, getDBStatusSummary } from './db-validator'

export interface BootValidationResult {
  valid: boolean
  env: {
    valid: boolean
    missing: string[]
    warnings: string[]
    errors: string[]
    summary: {
      core: 'ok' | 'missing'
      integrations: string[]
      optional: string[]
    }
  }
  db: {
    valid: boolean
    missingTables: string[]
    missingRLS: string[]
    errors: string[]
    summary: {
      tables: { total: number; missing: number }
      rls: { enabled: number; missing: number }
      status: 'ok' | 'missing'
    }
  }
  connectorStatus: {
    configured: number
    missing: number
    connectors: Array<{ id: string; configured: boolean }>
  }
}

export async function validateBoot(): Promise<BootValidationResult> {
  // Validate environment
  const envResult = validateEnvironment()
  const envSummary = getEnvStatusSummary()

  // Validate database
  const dbResult = await validateDatabase()
  const dbSummary = await getDBStatusSummary()

  // Check connector configuration
  const connectorStatus = getConnectorStatus()

  return {
    valid: envResult.valid && dbResult.valid,
    env: {
      ...envResult,
      summary: envSummary,
    },
    db: {
      ...dbResult,
      summary: dbSummary,
    },
    connectorStatus,
  }
}

function getConnectorStatus(): BootValidationResult['connectorStatus'] {
  const connectors = [
    { id: 'google', needs: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'] },
    { id: 'slack', needs: ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET'] },
    { id: 'notion', needs: ['NOTION_CLIENT_ID', 'NOTION_CLIENT_SECRET'] },
    { id: 'hubspot', needs: [] }, // API key stored in DB
    { id: 'pipedrive', needs: [] },
    { id: 'salesforce', needs: [] },
    { id: 'jira', needs: [] },
    { id: 'asana', needs: [] },
  ]

  const connectorList = connectors.map(connector => {
    const configured = connector.needs.every(envVar => !!process.env[envVar])
    return { id: connector.id, configured }
  })

  const configured = connectorList.filter(c => c.configured).length
  const missing = connectorList.filter(c => !c.configured).length

  return {
    configured,
    missing,
    connectors: connectorList,
  }
}

/**
 * Format validation result for display
 */
export function formatValidationResult(result: BootValidationResult): string {
  const lines: string[] = []

  lines.push('=== Boot Validation ===\n')

  // Environment
  lines.push('Environment:')
  if (result.env.valid) {
    lines.push('  ✅ Core variables: OK')
  } else {
    lines.push('  ❌ Core variables: MISSING')
    result.env.missing.forEach(v => lines.push(`    - ${v}`))
  }

  if (result.env.warnings.length > 0) {
    lines.push('  ⚠️  Warnings:')
    result.env.warnings.forEach(w => lines.push(`    - ${w}`))
  }

  // Database
  lines.push('\nDatabase:')
  if (result.db.valid) {
    lines.push('  ✅ Tables: OK')
    lines.push('  ✅ RLS: OK')
  } else {
    lines.push('  ❌ Issues found:')
    if (result.db.missingTables.length > 0) {
      lines.push('    Missing tables:')
      result.db.missingTables.forEach(t => lines.push(`      - ${t}`))
    }
    if (result.db.missingRLS.length > 0) {
      lines.push('    Missing RLS:')
      result.db.missingRLS.forEach(t => lines.push(`      - ${t}`))
    }
  }

  // Connectors
  lines.push('\nConnectors:')
  lines.push(`  Configured: ${result.connectorStatus.configured}`)
  lines.push(`  Missing: ${result.connectorStatus.missing}`)
  result.connectorStatus.connectors.forEach(c => {
    lines.push(`    ${c.configured ? '✅' : '❌'} ${c.id}`)
  })

  return lines.join('\n')
}
