/**
 * Dev Connector Certification Panel
 * 
 * Test connectors and verify they work
 */

'use client'

import { useState, useEffect } from 'react'

interface TestResult {
  connectorId: string
  success: boolean
  error?: string
  proof?: any
  rollback?: boolean
}

interface ConnectorInfo {
  id: string
  name: string
  description: string
  status: string
}

export default function DevConnectorsPage() {
  const [testing, setTesting] = useState<string | null>(null)
  const [results, setResults] = useState<TestResult[]>([])
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([])

  // Fetch connectors from API to avoid server/client boundary issues
  useEffect(() => {
    fetch('/api/dev/connectors')
      .then(res => res.json())
      .then(data => setConnectors(data.filter((c: ConnectorInfo) => c.id !== 'browser')))
      .catch(() => setConnectors([]))
  }, [])

  const testConnector = async (connectorId: string) => {
    setTesting(connectorId)
    
    try {
      const result = await fetch('/api/dev/test-connector', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connectorId }),
      })

      const data = await result.json()
      setResults(prev => [...prev, data])
    } catch (error: any) {
      setResults(prev => [...prev, {
        connectorId,
        success: false,
        error: error.message,
      }])
    } finally {
      setTesting(null)
    }
  }

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Connector Certification</h1>
      <p className="text-gray-600 mb-6">
        Test connectors to verify they work correctly. Each test runs a safe action and produces a proof bundle.
      </p>

      <div className="space-y-4">
        {connectors.map(connector => (
          <div key={connector.id} className="border p-4 rounded">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold">{connector.name}</h3>
                <p className="text-sm text-gray-600">{connector.description}</p>
                <p className="text-xs text-gray-500 mt-1">
                  Status: {connector.status}
                </p>
              </div>
              <button
                onClick={() => testConnector(connector.id)}
                disabled={testing === connector.id}
                className="px-4 py-2 bg-blue-500 text-white rounded disabled:opacity-50"
              >
                {testing === connector.id ? 'Testing...' : 'Test Connector'}
              </button>
            </div>

            {/* Show result if available */}
            {results.find(r => r.connectorId === connector.id) && (
              <div className="mt-4 p-3 bg-gray-100 rounded">
                {(() => {
                  const result = results.find(r => r.connectorId === connector.id)!
                  return (
                    <>
                      <div className="flex items-center gap-2 mb-2">
                        {result.success ? (
                          <span className="text-green-600">✅ Passed</span>
                        ) : (
                          <span className="text-red-600">❌ Failed</span>
                        )}
                        {result.rollback && (
                          <span className="text-blue-600">🔄 Rolled back</span>
                        )}
                      </div>
                      {result.error && (
                        <div className="text-sm text-red-600">{result.error}</div>
                      )}
                      {result.proof && (
                        <div className="text-xs text-gray-600 mt-2">
                          Proof: {result.proof.actionId}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Summary */}
      {results.length > 0 && (
        <div className="mt-6 p-4 bg-gray-100 rounded">
          <h3 className="font-semibold mb-2">Test Summary</h3>
          <div className="space-y-1 text-sm">
            <div>
              Passed: {results.filter(r => r.success).length} / {results.length}
            </div>
            <div>
              Failed: {results.filter(r => !r.success).length} / {results.length}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
