export const dynamic = 'force-dynamic'
/**
 * Test Connector Endpoint
 * 
 * Runs safe test actions for connector certification
 */

import { NextRequest, NextResponse } from 'next/server'
import { connectorRegistry } from '@/lib/connectors'
import { generateProofBundle } from '@/lib/executeos/proof-compliance'
import { createClient } from '@/lib/supabase/server'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_UI' as const

const TEST_USER_ID = 'test-user' // In production, use actual user ID from session

export async function POST(request: NextRequest) {
  try {
    const { connectorId } = await request.json()

    const connector = connectorRegistry.get(connectorId)
    if (!connector) {
      return NextResponse.json(
        { success: false, error: `Connector ${connectorId} not found` },
        { status: 404 }
      )
    }

    // Run connector-specific test
    const testResult = await runConnectorTest(connectorId, connector)

    return NextResponse.json(testResult)
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    )
  }
}

async function runConnectorTest(connectorId: string, connector: any): Promise<{
  connectorId: string
  success: boolean
  error?: string
  proof?: any
  rollback?: boolean
}> {
  try {
    // Check connector health
    const health = await connector.healthCheck(TEST_USER_ID)
    if (!health.healthy) {
      return {
        connectorId,
        success: false,
        error: `Connector not healthy: ${health.error}`,
      }
    }

    // Run test action based on connector type
    let testAction: string
    let testPayload: any
    let rollbackAction: string | null = null
    let rollbackPayload: any = null

    switch (connectorId) {
      case 'google':
        // Test: Draft email (not send)
        testAction = 'email.draft'
        testPayload = {
          to: 'test@example.com',
          subject: 'TEST-EXECUTEOS: Connector Test',
          body: 'This is a test email draft. Safe to delete.',
        }
        break

      case 'slack':
        // Test: Send to test channel
        testAction = 'slack.send_message'
        testPayload = {
          channel: process.env.SLACK_TEST_CHANNEL || '#test',
          text: 'TEST-EXECUTEOS: Connector test message',
        }
        break

      case 'notion':
        // Test: Create test page
        testAction = 'notion.create_page'
        testPayload = {
          databaseId: process.env.NOTION_TEST_DATABASE_ID,
          title: 'TEST-EXECUTEOS',
          content: 'This is a test page. Safe to delete.',
        }
        rollbackAction = 'notion.delete_page'
        break

      case 'hubspot':
      case 'pipedrive':
      case 'salesforce':
        // Test: Create test contact
        testAction = 'crm.create_contact'
        testPayload = {
          name: 'TEST-EXECUTEOS',
          email: 'test-executeos@example.com',
          company: 'Test Company',
        }
        rollbackAction = 'crm.delete_contact'
        break

      case 'jira':
      case 'asana':
        // Test: Create test task
        testAction = 'pm.create_task'
        testPayload = {
          title: 'TEST-EXECUTEOS: Connector Test',
          description: 'This is a test task. Safe to delete.',
          project: process.env.JIRA_TEST_PROJECT || process.env.ASANA_TEST_PROJECT,
        }
        rollbackAction = 'pm.delete_task'
        break

      default:
        return {
          connectorId,
          success: false,
          error: `No test action defined for connector ${connectorId}`,
        }
    }

    // Execute test action
    const result = await connector.runAction(TEST_USER_ID, testAction, testPayload, {
      requireApproval: false, // Dev test, skip approval
    })

    if (!result.success) {
      return {
        connectorId,
        success: false,
        error: result.error || 'Test action failed',
      }
    }

    // Rollback if possible
    let rolledBack = false
    if (rollbackAction && result.proof?.externalId) {
      try {
        rollbackPayload = { id: result.proof.externalId }
        await connector.runAction(TEST_USER_ID, rollbackAction, rollbackPayload, {
          requireApproval: false,
        })
        rolledBack = true
      } catch (rollbackError) {
        // Rollback failed, but test succeeded
        console.warn('Rollback failed:', rollbackError)
      }
    }

    return {
      connectorId,
      success: true,
      proof: result.proof,
      rollback: rolledBack,
    }
  } catch (error: any) {
    return {
      connectorId,
      success: false,
      error: error.message,
    }
  }
}
