/**
 * Base Connector
 * 
 * Abstract base class for all connector implementations
 */

import { Connector, ConnectorType, ConnectorStatus, ConnectorCapability, ConnectorProof } from './types'

export abstract class BaseConnector implements Connector {
  abstract id: string
  abstract type: ConnectorType
  abstract name: string
  abstract description: string
  abstract capabilities: ConnectorCapability[]

  status: ConnectorStatus = 'disconnected'
  lastCheck?: string

  abstract connect(userId: string, config?: any): Promise<{ success: boolean; error?: string }>
  abstract healthCheck(userId: string): Promise<{ healthy: boolean; error?: string }>
  abstract runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }>
  abstract getProof(actionId: string): Promise<ConnectorProof | null>
  abstract disconnect(userId: string): Promise<{ success: boolean; error?: string }>

  listCapabilities(): ConnectorCapability[] {
    return this.capabilities
  }

  protected generateProof(
    actionId: string,
    action: string,
    payload: any,
    result: any,
    externalId?: string,
    externalLink?: string,
    screenshot?: string
  ): ConnectorProof {
    return {
      actionId,
      timestamp: new Date().toISOString(),
      action,
      payload,
      result,
      externalId,
      externalLink,
      screenshot,
    }
  }
}
