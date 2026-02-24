/**
 * OKTA PASSIVE INTEGRATION — Adapter Implementation
 */

import type { OperationalState } from '@executionos/sdk'
import type { LocalAdapter, Checkpoint } from '@executionos/mirror-worker'
import { createHash } from 'crypto'

export class OktaAdapter implements LocalAdapter {
  private oktaDomain: string
  private oktaApiToken: string

  constructor() {
    this.oktaDomain = process.env.OKTA_DOMAIN || ''
    this.oktaApiToken = process.env.OKTA_API_TOKEN || ''

    if (!this.oktaDomain || !this.oktaApiToken) {
      throw new Error('OKTA_DOMAIN and OKTA_API_TOKEN must be set')
    }
  }

  async apply(state: OperationalState): Promise<void> {
    const { subject, state: stateValue } = state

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
    // Parse resourceId format: userId:groupId or userId:appId
    const [userId, resourceIdPart] = resourceId.split(':')

    // Determine if it's a group or app
    if (resourceIdPart.startsWith('app-')) {
      const appId = resourceIdPart.replace('app-', '')
      await this.removeUserFromApp(userId, appId)
    } else {
      const groupId = resourceIdPart
      await this.removeUserFromGroup(userId, groupId)
    }
  }

  private async grantAccess(resourceId: string): Promise<void> {
    const [userId, resourceIdPart] = resourceId.split(':')

    if (resourceIdPart.startsWith('app-')) {
      const appId = resourceIdPart.replace('app-', '')
      await this.assignUserToApp(userId, appId)
    } else {
      const groupId = resourceIdPart
      await this.assignUserToGroup(userId, groupId)
    }
  }

  private async removeUserFromApp(userId: string, appId: string): Promise<void> {
    const response = await fetch(
      `https://${this.oktaDomain}/api/v1/apps/${appId}/users/${userId}`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `SSWS ${this.oktaApiToken}`,
        },
      }
    )

    if (!response.ok && response.status !== 404) {
      throw new Error(`Okta API error: ${response.statusText}`)
    }
  }

  private async assignUserToApp(userId: string, appId: string): Promise<void> {
    const response = await fetch(
      `https://${this.oktaDomain}/api/v1/apps/${appId}/users`,
      {
        method: 'POST',
        headers: {
          'Authorization': `SSWS ${this.oktaApiToken}`,
          'Content-Type': 'application/json',
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Okta API error: ${response.statusText}`)
    }
  }

  private async removeUserFromGroup(userId: string, groupId: string): Promise<void> {
    const response = await fetch(
      `https://${this.oktaDomain}/api/v1/groups/${groupId}/users/${userId}`,
      {
        method: 'DELETE',
        headers: {
          'Authorization': `SSWS ${this.oktaApiToken}`,
        },
      }
    )

    if (!response.ok && response.status !== 404) {
      throw new Error(`Okta API error: ${response.statusText}`)
    }
  }

  private async assignUserToGroup(userId: string, groupId: string): Promise<void> {
    const response = await fetch(
      `https://${this.oktaDomain}/api/v1/groups/${groupId}/users/${userId}`,
      {
        method: 'PUT',
        headers: {
          'Authorization': `SSWS ${this.oktaApiToken}`,
        },
      }
    )

    if (!response.ok) {
      throw new Error(`Okta API error: ${response.statusText}`)
    }
  }

  async getCheckpoint(): Promise<Checkpoint> {
    return {
      last_execution_event_id: null,
      last_seen_timestamp: new Date(0).toISOString(),
      last_applied_hash: null,
    }
  }

  async setCheckpoint(checkpoint: Checkpoint): Promise<void> {
    // Save checkpoint
  }

  async getStateHash(): Promise<string> {
    return createHash('sha256').update('okta-state').digest('hex')
  }

  async close(): Promise<void> {
    // Cleanup
  }
}
