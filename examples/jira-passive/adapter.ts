/**
 * JIRA PASSIVE INTEGRATION — Adapter Implementation
 */

// OperationalState type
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

// LocalAdapter interface
interface LocalAdapter {
  apply(state: OperationalState): Promise<void>
  getCheckpoint(): Promise<Checkpoint>
  setCheckpoint(checkpoint: Checkpoint): Promise<void>
  getStateHash(): Promise<string>
  close(): Promise<void>
}

interface Checkpoint {
  last_execution_event_id: string | null
  last_seen_timestamp: string
  last_applied_hash: string | null
}
import { createHash } from 'crypto'

export class JiraAdapter implements LocalAdapter {
  private jiraApiUrl: string
  private jiraApiToken: string
  private jiraEmail: string
  private checkpoint: Checkpoint | null = null

  constructor() {
    this.jiraApiUrl = process.env.JIRA_API_URL || ''
    this.jiraApiToken = process.env.JIRA_API_TOKEN || ''
    this.jiraEmail = process.env.JIRA_EMAIL || ''

    if (!this.jiraApiUrl || !this.jiraApiToken || !this.jiraEmail) {
      throw new Error('JIRA_API_URL, JIRA_API_TOKEN, and JIRA_EMAIL must be set')
    }
  }

  async apply(state: OperationalState): Promise<void> {
    const { subject, state: stateValue, finality } = state

    // Map ExecutionOS state to Jira issue status
    if (subject.type === 'ticket' || subject.type === 'issue') {
      const jiraStatus = this.mapStateToJiraStatus(stateValue, finality)
      await this.updateIssueStatus(subject.fingerprint, jiraStatus)
    }
  }

  private mapStateToJiraStatus(state: string, finality: string): string {
    // Map ExecutionOS states to Jira statuses
    if (state === 'closed' || state === 'resolved') return 'Done'
    if (state === 'in_progress' || state === 'active') return 'In Progress'
    if (state === 'blocked' || state === 'conflict') return 'Blocked'
    if (state === 'pending' || state === 'open') return 'To Do'
    return 'To Do'
  }

  private async updateIssueStatus(issueKey: string, status: string): Promise<void> {
    // Get transition ID for status
    const transitions = await this.getTransitions(issueKey)
    const transition = transitions.find((t: any) => t.to.name === status)

    if (!transition) {
      console.warn(`[JiraAdapter] No transition found for status: ${status}`)
      return
    }

    // Execute transition
    const response = await fetch(
      `${this.jiraApiUrl}/rest/api/3/issue/${issueKey}/transitions`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${Buffer.from(`${this.jiraEmail}:${this.jiraApiToken}`).toString('base64')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transition: { id: transition.id },
        }),
      }
    )

    if (!response.ok) {
      throw new Error(`Jira API error: ${response.statusText}`)
    }
  }

  private async getTransitions(issueKey: string): Promise<any[]> {
    const response = await fetch(
      `${this.jiraApiUrl}/rest/api/3/issue/${issueKey}/transitions`,
      {
        headers: {
          'Authorization': `Basic ${Buffer.from(`${this.jiraEmail}:${this.jiraApiToken}`).toString('base64')}`,
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Jira API error: ${response.statusText}`)
    }

    const data = await response.json()
    return data.transitions || []
  }

  async getCheckpoint(): Promise<Checkpoint> {
    if (this.checkpoint) {
      return this.checkpoint
    }

    // Load from database or file
    // For this example, return default
    return {
      last_execution_event_id: null,
      last_seen_timestamp: new Date(0).toISOString(),
      last_applied_hash: null,
    }
  }

  async setCheckpoint(checkpoint: Checkpoint): Promise<void> {
    this.checkpoint = checkpoint
    // Save to database or file
  }

  async getStateHash(): Promise<string> {
    // Compute hash of current state
    // For this example, return empty
    return createHash('sha256').update('jira-state').digest('hex')
  }

  async close(): Promise<void> {
    // Cleanup
  }
}
