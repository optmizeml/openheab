/**
 * PHASE 5: Connector Marketplace Page
 * 
 * One-click connect flow with honest scope explanation
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'

interface Connector {
  id: string
  name: string
  description: string
  type: 'oauth' | 'api_key' | 'browser'
  scopes: string[]
  connected: boolean
  connectUrl: string
}

export default function ConnectorsPage() {
  const router = useRouter()
  const [connectors, setConnectors] = useState<Connector[]>([])
  const [connecting, setConnecting] = useState<string | null>(null)

  useEffect(() => {
    fetchConnectors()
  }, [])

  const fetchConnectors = async () => {
    try {
      const res = await fetch('/api/connectors')
      const data = await res.json()
      setConnectors(data)
    } catch (error) {
      console.error('Failed to fetch connectors:', error)
    }
  }

  const handleConnect = async (connector: Connector) => {
    setConnecting(connector.id)
    
    try {
      if (connector.type === 'oauth') {
        // Redirect to OAuth flow
        window.location.href = connector.connectUrl
      } else if (connector.type === 'api_key') {
        // Show API key input modal
        const apiKey = prompt(`Enter your ${connector.name} API key:`)
        if (apiKey) {
          const res = await fetch('/api/connectors/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              connectorId: connector.id,
              apiKey,
            }),
          })
          
          if (res.ok) {
            await fetchConnectors()
          }
        }
      }
    } catch (error) {
      console.error('Failed to connect:', error)
    } finally {
      setConnecting(null)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-3xl font-bold mb-2">Connector Marketplace</h1>
        <p className="text-gray-600 mb-8">
          Connect your tools to enable automatic execution. No connector? No problem—I can still do it via the browser operator.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {connectors.map((connector) => (
            <div
              key={connector.id}
              className="bg-white rounded-lg shadow-md p-6 border border-gray-200"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">{connector.name}</h3>
                {connector.connected && (
                  <span className="px-2 py-1 bg-green-100 text-green-800 text-sm rounded">
                    Connected
                  </span>
                )}
              </div>

              <p className="text-gray-600 mb-4">{connector.description}</p>

              {connector.scopes.length > 0 && (
                <div className="mb-4">
                  <p className="text-sm font-medium text-gray-700 mb-2">What I'll access:</p>
                  <ul className="text-sm text-gray-600 space-y-1">
                    {connector.scopes.slice(0, 3).map((scope, i) => (
                      <li key={i}>• {scope}</li>
                    ))}
                    {connector.scopes.length > 3 && (
                      <li className="text-gray-400">+ {connector.scopes.length - 3} more</li>
                    )}
                  </ul>
                </div>
              )}

              <button
                onClick={() => handleConnect(connector)}
                disabled={connecting === connector.id || connector.connected}
                className={`w-full py-2 px-4 rounded-md font-medium ${
                  connector.connected
                    ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                    : connecting === connector.id
                    ? 'bg-blue-400 text-white cursor-wait'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {connecting === connector.id
                  ? 'Connecting...'
                  : connector.connected
                  ? 'Connected'
                  : 'Connect'}
              </button>

              {!connector.connected && (
                <p className="mt-2 text-xs text-gray-500 text-center">
                  Or use browser operator instead
                </p>
              )}
            </div>
          ))}
        </div>

        <div className="mt-8 p-6 bg-blue-50 rounded-lg border border-blue-200">
          <h3 className="text-lg font-semibold mb-2">No Limits Guarantee</h3>
          <p className="text-gray-700">
            Even if a connector isn't connected, I can still complete your task through:
          </p>
          <ul className="mt-2 space-y-1 text-gray-600">
            <li>• <strong>Browser Operator:</strong> I'll navigate and complete the task step-by-step</li>
            <li>• <strong>Assisted Steps:</strong> I'll prepare everything for you to paste</li>
            <li>• <strong>Delegated Specs:</strong> I'll provide API specs or webhook instructions</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
