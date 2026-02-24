/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Status view
 * Calm infrastructure: no dashboards, no charts. Plain status and actions.
 */

'use client'

import { useState } from 'react'
import { V13_1ConnectCompleted } from '@/components/operator/v13_1-connect-completed'
import ConnectionCard from './connection-card'
import EventsTable from './events-table'
import ConnectButton from './connect-button'
import SidecarRuntimeStatus from './sidecar-runtime-status'
import ExecutionQueuePanel from './execution-queue-panel'

interface Connector {
  id: string
  system_name: string
  auth_type: string
  status: string
  scopes_json: string[]
  metadata: Record<string, unknown>
  created_at: string
  updated_at: string
  last_used_at?: string
  last_test_at?: string
  last_error_code?: string
}

interface ConnectorEvent {
  id: string
  connection_id: string
  event_type: string
  detail_json: Record<string, unknown>
  created_at: string
}

interface ConnectorsDashboardProps {
  organizationId: string
  connections: Connector[]
  events: ConnectorEvent[]
  pendingByConnection?: Record<string, { count: number; lastErrorCode: string | null }>
  connected?: string
  error?: string
  connectionId?: string
}

const CONNECTOR_GROUPS = {
  Ticketing: ['jira', 'zendesk', 'salesforce'],
  Communications: ['slack'],
  Identity: ['okta', 'microsoft', 'google'],
  Accounting: ['xero', 'stripe'],
}

const CONNECTOR_INFO: Record<string, { name: string; description: string; actions: string[] }> = {
  jira: {
    name: 'Jira',
    description: 'Close tickets, add comments, update fields',
    actions: ['Close ticket', 'Add comment', 'Update field', 'Transition issue'],
  },
  zendesk: {
    name: 'Zendesk',
    description: 'Add internal notes, close tickets',
    actions: ['Add internal note', 'Close ticket'],
  },
  slack: {
    name: 'Slack',
    description: 'Post messages to channels',
    actions: ['Post message'],
  },
  google: {
    name: 'Google Workspace',
    description: 'Gmail labels, Calendar notes',
    actions: ['Add label', 'List labels', 'Post reference'],
  },
  microsoft: {
    name: 'Microsoft',
    description: 'Reference propagation',
    actions: ['Post reference'],
  },
  okta: {
    name: 'Okta',
    description: 'Access management (strict gates)',
    actions: ['Grant access', 'Revoke access', 'Post reference'],
  },
  xero: {
    name: 'Xero',
    description: 'Accounting operations',
    actions: ['Attach reference note', 'Mark invoice paid'],
  },
  stripe: {
    name: 'Stripe',
    description: 'Payment operations (metadata, invoices)',
    actions: ['Add metadata', 'Mark uncollectible'],
  },
  salesforce: {
    name: 'Salesforce',
    description: 'Case comments and close case (gated)',
    actions: ['Add Case comment', 'Close Case'],
  },
}

export default function ConnectorsDashboard({
  organizationId,
  connections,
  events,
  pendingByConnection = {},
  connected,
  error,
  connectionId,
}: ConnectorsDashboardProps) {
  const [selectedSystem, setSelectedSystem] = useState<string | null>(null)

  // Group connectors by category
  const groupedConnectors: Record<string, string[]> = {}
  for (const [category, systems] of Object.entries(CONNECTOR_GROUPS)) {
    groupedConnectors[category] = systems
  }

  const getConnectionForSystem = (systemName: string): Connector | undefined => {
    return connections.find((c) => c.system_name === systemName)
  }

  const getLastEventSnippet = (connectionId: string): { event_type: string; created_at: string } | null => {
    const e = events.find((ev) => ev.connection_id === connectionId)
    return e ? { event_type: e.event_type, created_at: e.created_at } : null
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      {connected && <V13_1ConnectCompleted connected={connected} />}
      <div className="max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-semibold text-gray-900 mb-2">Connectors</h1>
          <p className="text-gray-600">
            Connect once. Run processes from here.
          </p>
        </div>

        {/* Success/Error Messages */}
        {connected && (
          <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded">
            <p className="text-green-800">
              Successfully connected {CONNECTOR_INFO[connected]?.name || connected}
            </p>
          </div>
        )}
        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded">
            <p className="text-red-800">Connection failed: {error}</p>
          </div>
        )}

        {/* Sidecar + Runtime Status */}
        <div className="mb-8">
          <SidecarRuntimeStatus organizationId={organizationId} />
        </div>

        {/* Pending tasks */}
        <div className="mb-8">
          <ExecutionQueuePanel organizationId={organizationId} />
        </div>

        {/* Connector Groups */}
        {Object.entries(groupedConnectors).map(([category, systems]) => (
          <div key={category} className="mb-8">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">{category}</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {systems.map((systemName) => {
                const connection = getConnectionForSystem(systemName)
                const info = CONNECTOR_INFO[systemName] || {
                  name: systemName,
                  description: 'Connector',
                  actions: [],
                }

                return (
                  <ConnectionCard
                    key={systemName}
                    systemName={systemName}
                    connection={connection}
                    info={info}
                    organizationId={organizationId}
                    onConnect={() => setSelectedSystem(systemName)}
                    lastEventSnippet={connection ? getLastEventSnippet(connection.id) : null}
                    pendingFinishCount={connection ? (pendingByConnection[connection.id]?.count ?? 0) : 0}
                    pendingFinishLastErrorCode={connection ? (pendingByConnection[connection.id]?.lastErrorCode ?? null) : null}
                  />
                )
              })}
            </div>
          </div>
        ))}

        {/* Events Table */}
        <div className="mt-12">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">Recent Events</h2>
          <EventsTable events={events} connections={connections} />
        </div>
      </div>
    </div>
  )
}
