/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Connection Card Component
 * 
 * Card showing connection status and actions for a connector.
 */

'use client'

import { useState } from 'react'
import ConnectButton from './connect-button'

interface Connection {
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

interface ConnectionCardProps {
  systemName: string
  connection?: Connection
  info: {
    name: string
    description: string
    actions: string[]
  }
  organizationId: string
  onConnect: () => void
  lastEventSnippet?: { event_type: string; created_at: string } | null
  pendingFinishCount?: number
  pendingFinishLastErrorCode?: string | null
}

export default function ConnectionCard({
  systemName,
  connection,
  info,
  organizationId,
  onConnect,
  lastEventSnippet = null,
  pendingFinishCount = 0,
  pendingFinishLastErrorCode = null,
}: ConnectionCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [testing, setTesting] = useState(false)

  const status = connection?.status || 'not_connected'
  const actionableLabel =
    status === 'active' && !(connection?.metadata?.expires_at && new Date(connection.metadata.expires_at as string) < new Date())
      ? 'Connected'
      : status === 'needs_reauth'
        ? 'Needs Reauth'
        : status === 'revoked'
          ? 'Revoked'
          : status === 'error'
            ? 'Error'
            : 'Not connected'
  const needsReauth =
    status === 'needs_reauth' ||
    (connection?.metadata?.expires_at &&
      new Date(connection.metadata.expires_at as string) < new Date())

  const handleTest = async () => {
    setTesting(true)
    try {
      const res = await fetch(`/api/connectors/${systemName}/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId, connectionId: connection?.id }),
      })
      const data = await res.json()
      if (data.ok) {
        alert('Connection test successful')
        window.location.reload()
      } else {
        alert(`Connection test failed: ${data.details?.error_code || data.details?.error || 'Unknown error'}`)
        window.location.reload()
      }
    } catch (error) {
      alert('Connection test failed')
    } finally {
      setTesting(false)
    }
  }

  const handleRevoke = async () => {
    if (!confirm(`Revoke ${info.name} connection?`)) return

    try {
      const res = await fetch(`/api/connectors/${systemName}/revoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organizationId }),
      })
      if (res.ok) {
        window.location.reload()
      } else {
        alert('Failed to revoke connection')
      }
    } catch (error) {
      alert('Failed to revoke connection')
    }
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6">
      <div className="flex items-start justify-between mb-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">{info.name}</h3>
          <p className="text-sm text-gray-600 mt-1">{info.description}</p>
        </div>
        <div>
          <span
            className={`px-2 py-1 text-xs font-medium rounded ${
              actionableLabel === 'Connected'
                ? 'bg-green-100 text-green-800'
                : actionableLabel === 'Needs Reauth'
                  ? 'bg-yellow-100 text-yellow-800'
                  : actionableLabel === 'Revoked'
                    ? 'bg-gray-100 text-gray-800'
                    : actionableLabel === 'Error'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-gray-100 text-gray-600'
            }`}
          >
            {actionableLabel}
          </span>
        </div>
      </div>

      {/* Actions Supported */}
      {info.actions.length > 0 && (
        <div className="mb-4">
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-sm text-gray-600 hover:text-gray-900"
          >
            {isExpanded ? 'Hide' : 'Show'} actions ({info.actions.length})
          </button>
          {isExpanded && (
            <ul className="mt-2 space-y-1">
              {info.actions.map((action, idx) => (
                <li key={idx} className="text-sm text-gray-700">
                  • {action}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Scopes (if OAuth) */}
      {connection && connection.auth_type === 'oauth' && connection.scopes_json.length > 0 && (
        <div className="mb-4">
          <p className="text-xs text-gray-500">
            Scopes: {connection.scopes_json.slice(0, 2).join(', ')}
            {connection.scopes_json.length > 2 && ` +${connection.scopes_json.length - 2} more`}
          </p>
        </div>
      )}

      {/* Pending finishes (guaranteed finish queue) */}
      {pendingFinishCount > 0 && (
        <div className="text-xs mb-4 p-2 bg-amber-50 border border-amber-200 rounded">
          <p className="text-amber-800">Pending finishes: {pendingFinishCount}</p>
          {pendingFinishLastErrorCode && (
            <p className="text-amber-700 mt-0.5">Last error: {pendingFinishLastErrorCode}</p>
          )}
        </div>
      )}

      {/* Last test / last event */}
      {(connection?.last_test_at || lastEventSnippet) && (
        <div className="text-xs text-gray-500 mb-4 space-y-0.5">
          {connection?.last_test_at && (
            <p>Last test: {new Date(connection.last_test_at).toLocaleString()}</p>
          )}
          {connection?.last_error_code && (
            <p className="text-amber-700">Last error: {connection.last_error_code}</p>
          )}
          {lastEventSnippet && (
            <p>Last event: {lastEventSnippet.event_type} at {new Date(lastEventSnippet.created_at).toLocaleString()}</p>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2">
        {!connection || needsReauth ? (
          <ConnectButton
            systemName={systemName}
            organizationId={organizationId}
            label={connection ? 'Reconnect' : 'Connect'}
            onConnect={onConnect}
          />
        ) : (
          <>
            <button
              onClick={handleTest}
              disabled={testing}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
            >
              {testing ? 'Testing...' : 'Test'}
            </button>
            <button
              onClick={handleRevoke}
              className="px-3 py-1.5 text-sm font-medium text-red-700 bg-white border border-red-300 rounded hover:bg-red-50"
            >
              Revoke
            </button>
          </>
        )}
      </div>
    </div>
  )
}
