/**
 * INTEGRATION COLLAPSE CLI — Adapter Generator
 */

import { writeFile, mkdir } from 'fs/promises'
import { join } from 'path'

const ADAPTER_TEMPLATES: Record<string, string> = {
  jira: `// OperationalState type
interface OperationalState {
  subject: { type: string; fingerprint: string }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  canonical: boolean
}

interface Checkpoint {
  last_execution_event_id: string | null
  last_seen_timestamp: string
  last_applied_hash: string | null
}

interface LocalAdapter {
  apply(state: OperationalState): Promise<void>
  getCheckpoint(): Promise<Checkpoint>
  setCheckpoint(checkpoint: Checkpoint): Promise<void>
  getStateHash(): Promise<string>
  close(): Promise<void>
}

export class JiraAdapter implements LocalAdapter {
  async apply(state: OperationalState): Promise<void> {
    const { subject, state: stateValue, finality } = state
    
    // Map ExecutionOS state to Jira issue status
    if (subject.type === 'ticket') {
      const jiraStatus = this.mapStateToJiraStatus(stateValue, finality)
      
      // Update Jira issue via API
      await this.updateIssueStatus(subject.fingerprint, jiraStatus)
    }
  }
  
  private mapStateToJiraStatus(state: string, finality: string): string {
    if (state === 'closed' || state === 'resolved') return 'Done'
    if (state === 'in_progress') return 'In Progress'
    if (state === 'blocked' || state === 'conflict') return 'Blocked'
    return 'To Do'
  }
  
  private async updateIssueStatus(issueKey: string, status: string): Promise<void> {
    // Implement Jira API call
    // POST /rest/api/3/issue/{issueKey}/transitions
  }
  
  async getCheckpoint() {
    // Return last checkpoint from your database
  }
  
  async setCheckpoint(checkpoint: any) {
    // Save checkpoint to your database
  }
  
  async getStateHash() {
    // Compute hash of current state
  }
  
  async close() {
    // Cleanup
  }
}`,

  xero: `// OperationalState type
interface OperationalState {
  subject: { type: string; fingerprint: string }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  canonical: boolean
}

interface Checkpoint {
  last_execution_event_id: string | null
  last_seen_timestamp: string
  last_applied_hash: string | null
}

interface LocalAdapter {
  apply(state: OperationalState): Promise<void>
  getCheckpoint(): Promise<Checkpoint>
  setCheckpoint(checkpoint: Checkpoint): Promise<void>
  getStateHash(): Promise<string>
  close(): Promise<void>
}

export class XeroAdapter implements LocalAdapter {
  async apply(state: OperationalState): Promise<void> {
    const { subject, state: stateValue, finality } = state
    
    // Map ExecutionOS state to Xero invoice status
    if (subject.type === 'invoice') {
      const xeroStatus = this.mapStateToXeroStatus(stateValue, finality)
      
      // Update Xero invoice via API
      await this.updateInvoiceStatus(subject.fingerprint, xeroStatus)
    }
  }
  
  private mapStateToXeroStatus(state: string, finality: string): string {
    if (state === 'paid' && finality === 'irreversible') return 'PAID'
    if (state === 'paid') return 'AUTHORISED'
    if (state === 'invalid' || state === 'revoked') return 'VOIDED'
    return 'AUTHORISED'
  }
  
  private async updateInvoiceStatus(invoiceId: string, status: string): Promise<void> {
    // Implement Xero API call
    // PUT /api.xro/2.0/Invoices/{invoiceId}
  }
  
  async getCheckpoint() {
    // Return last checkpoint from your database
  }
  
  async setCheckpoint(checkpoint: any) {
    // Save checkpoint to your database
  }
  
  async getStateHash() {
    // Compute hash of current state
  }
  
  async close() {
    // Cleanup
  }
}`,

  okta: `// OperationalState type
interface OperationalState {
  subject: { type: string; fingerprint: string }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  canonical: boolean
}

interface Checkpoint {
  last_execution_event_id: string | null
  last_seen_timestamp: string
  last_applied_hash: string | null
}

interface LocalAdapter {
  apply(state: OperationalState): Promise<void>
  getCheckpoint(): Promise<Checkpoint>
  setCheckpoint(checkpoint: Checkpoint): Promise<void>
  getStateHash(): Promise<string>
  close(): Promise<void>
}

export class OktaAdapter implements LocalAdapter {
  async apply(state: OperationalState): Promise<void> {
    const { subject, state: stateValue, finality } = state
    
    // Map ExecutionOS state to Okta user/app assignment
    if (subject.type === 'service_access') {
      if (stateValue === 'revoked' || stateValue === 'access_revoked') {
        await this.revokeAccess(subject.fingerprint)
      } else if (stateValue === 'granted' || stateValue === 'valid') {
        await this.grantAccess(subject.fingerprint)
      }
    }
  }
  
  private async revokeAccess(resourceId: string): Promise<void> {
    // Implement Okta API call
    // DELETE /api/v1/users/{userId}/groups/{groupId}
    // or DELETE /api/v1/apps/{appId}/users/{userId}
  }
  
  private async grantAccess(resourceId: string): Promise<void> {
    // Implement Okta API call
    // POST /api/v1/users/{userId}/groups
    // or POST /api/v1/apps/{appId}/users
  }
  
  async getCheckpoint() {
    // Return last checkpoint from your database
  }
  
  async setCheckpoint(checkpoint: any) {
    // Save checkpoint to your database
  }
  
  async getStateHash() {
    // Compute hash of current state
  }
  
  async close() {
    // Cleanup
  }
}`,

  custom: `// OperationalState type
interface OperationalState {
  subject: { type: string; fingerprint: string }
  state: string
  finality: 'soft' | 'firm' | 'irreversible'
  assumed: boolean
  reliance: 'advisory' | 'safe_to_rely' | 'must_rely'
  authority_stage: 'advisory' | 'blocking' | 'native'
  effective_at: string
  proof: {
    execution_event_id?: string
    settlement_id?: string
    hash_proof?: string
    chain_proof?: Record<string, unknown>
  }
  canonical: boolean
}

interface Checkpoint {
  last_execution_event_id: string | null
  last_seen_timestamp: string
  last_applied_hash: string | null
}

interface LocalAdapter {
  apply(state: OperationalState): Promise<void>
  getCheckpoint(): Promise<Checkpoint>
  setCheckpoint(checkpoint: Checkpoint): Promise<void>
  getStateHash(): Promise<string>
  close(): Promise<void>
}

export class CustomAdapter implements LocalAdapter {
  async apply(state: OperationalState): Promise<void> {
    // TODO: Implement state application logic
    // Map OperationalState to your local system's state
    // Example:
    // if (state.subject.type === 'invoice' && state.state === 'paid') {
    //   await this.updateInvoiceStatus(state.subject.fingerprint, 'PAID')
    // }
  }
  
  async getCheckpoint(): Promise<Checkpoint> {
    // TODO: Return last checkpoint from your database
    return {
      last_execution_event_id: null,
      last_seen_timestamp: new Date(0).toISOString(),
      last_applied_hash: null,
    }
  }
  
  async setCheckpoint(checkpoint: Checkpoint): Promise<void> {
    // TODO: Save checkpoint to your database
  }
  
  async getStateHash(): Promise<string> {
    // TODO: Compute deterministic hash of current state
    // This should hash all applied states in a deterministic way
    return ''
  }
  
  async close(): Promise<void> {
    // TODO: Cleanup resources (close database connections, etc.)
  }
}`,
}

export async function generateAdapter(
  systemType: string,
  outputDir: string
): Promise<void> {
  const template = ADAPTER_TEMPLATES[systemType] || ADAPTER_TEMPLATES.custom

  await mkdir(outputDir, { recursive: true })

  const fileName = systemType === 'custom' ? 'adapter.ts' : `${systemType}-adapter.ts`
  const filePath = join(outputDir, fileName)

  await writeFile(filePath, template, 'utf-8')

  // Also generate package.json and README
  const packageJson = {
    name: `@executionos/adapter-${systemType}`,
    version: '1.0.0',
    main: fileName.replace('.ts', '.js'),
    dependencies: {
      '@executionos/mirror-worker': '^1.0.0',
      '@executionos/sdk': '^1.0.0',
    },
  }

  await writeFile(
    join(outputDir, 'package.json'),
    JSON.stringify(packageJson, null, 2),
    'utf-8'
  )

  const readme = `# ${systemType.charAt(0).toUpperCase() + systemType.slice(1)} Adapter

Generated adapter for ExecutionOS Mirror Worker.

## Usage

\`\`\`typescript
import { ${systemType.charAt(0).toUpperCase() + systemType.slice(1)}Adapter } from './${fileName}'
import { MirrorWorker } from '@executionos/mirror-worker'

const adapter = new ${systemType.charAt(0).toUpperCase() + systemType.slice(1)}Adapter()
const worker = new MirrorWorker({
  organizationId: process.env.EXECUTIONOS_ORGANIZATION_ID!,
  externalSystem: '${systemType}',
  executionosApiUrl: process.env.EXECUTIONOS_API_URL || 'https://api.executionos.com',
  adapter,
})

await worker.start()
\`\`\`

## Implementation

Complete the TODO items in \`${fileName}\` to map ExecutionOS states to your system.

## Environment Variables

Set these environment variables:
- \`EXECUTIONOS_ORGANIZATION_ID\` - Your organization ID
- \`EXECUTIONOS_EXTERNAL_SYSTEM\` - Your system identifier
- \`EXECUTIONOS_API_URL\` - ExecutionOS API URL (optional)
- \`EXECUTIONOS_API_KEY\` - API key (optional)
- \`DATABASE_URL\` - Database connection string (for checkpoint storage)
`

  await writeFile(join(outputDir, 'README.md'), readme, 'utf-8')
}
