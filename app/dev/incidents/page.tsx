/**
 * Dev Incidents Panel
 * 
 * Shows top failing connectors and incidents
 */

import { getTopFailingConnectors, getLastIncidents, exportIncidentBundle } from '@/lib/executeos/failure-budget'

export default async function DevIncidentsPage() {
  const topFailing = await getTopFailingConnectors(10)
  const lastIncidents = await getLastIncidents(50)

  async function exportBundle(formData: FormData) {
    'use server'
    const bundle = await exportIncidentBundle()
    // Create download response
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'incident-bundle.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-4">Incident Dashboard</h1>

      <div className="space-y-6">
        {/* Top Failing Connectors */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Top Failing Connectors (Last 24h)</h2>
          <div className="bg-gray-100 p-4 rounded">
            {topFailing.length === 0 ? (
              <p className="text-gray-600">No failures in last 24 hours ✅</p>
            ) : (
              <table className="w-full">
                <thead>
                  <tr>
                    <th className="text-left">Connector</th>
                    <th className="text-left">Error Count</th>
                    <th className="text-left">Last Error</th>
                  </tr>
                </thead>
                <tbody>
                  {topFailing.map(connector => (
                    <tr key={connector.connectorId}>
                      <td>{connector.connectorId}</td>
                      <td className="text-red-600">{connector.errorCount}</td>
                      <td className="text-sm text-gray-600">
                        {new Date(connector.lastError).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Last 50 Incidents */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Last 50 Incidents</h2>
          <div className="bg-gray-100 p-4 rounded max-h-96 overflow-y-auto">
            {lastIncidents.length === 0 ? (
              <p className="text-gray-600">No incidents recorded ✅</p>
            ) : (
              <div className="space-y-2">
                {lastIncidents.map(incident => (
                  <div key={incident.id} className="border-b pb-2">
                    <div className="flex justify-between">
                      <span className="font-semibold">{incident.connectorId}</span>
                      <span className="text-sm text-gray-600">
                        {new Date(incident.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <div className="text-sm text-gray-700 mt-1">
                      <strong>Action:</strong> {incident.action}
                    </div>
                    <div className="text-sm text-red-600 mt-1">
                      <strong>Error:</strong> {incident.error}
                    </div>
                    {incident.stackTrace && (
                      <details className="mt-2">
                        <summary className="text-xs text-gray-500 cursor-pointer">Stack Trace</summary>
                        <pre className="text-xs bg-gray-200 p-2 mt-1 overflow-x-auto">
                          {incident.stackTrace}
                        </pre>
                      </details>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Export Bundle */}
        <section>
          <h2 className="text-xl font-semibold mb-2">Export Incident Bundle</h2>
          <form action={exportBundle}>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-500 text-white rounded"
            >
              Export Incident Bundle (JSON)
            </button>
          </form>
        </section>
      </div>
    </div>
  )
}
