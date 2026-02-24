'use client'

interface StatusContentProps {
  metrics: Array<{ metric_type: string; status: string; count: number }>
  connections: Array<{ provider: string; email: string | null; connected_at: string; token_expires_at: string | null }>
  recentErrors: Array<{ id: string; metric_type: string; integration: string | null; error_message: string | null; created_at: string }>
}

export function StatusContent({ metrics, connections, recentErrors }: StatusContentProps) {
  const metricMap: Record<string, Record<string, number>> = {}
  for (const metric of metrics) {
    if (!metricMap[metric.metric_type]) {
      metricMap[metric.metric_type] = {}
    }
    metricMap[metric.metric_type][metric.status] = metric.count
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold">System Status</h1>
          <a href="/dashboard" className="text-sm text-gray-600 hover:text-gray-900">
            Dashboard
          </a>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        {/* OAuth Connections */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Connected Integrations</h2>
          <div className="space-y-3">
            {connections.map((conn) => (
              <div key={conn.provider} className="flex justify-between items-center py-2 border-b last:border-0">
                <div>
                  <p className="font-medium capitalize">{conn.provider}</p>
                  <p className="text-sm text-gray-600">{conn.email || 'N/A'}</p>
                </div>
                <div className="text-right">
                  <span className={`px-2 py-1 text-xs rounded ${
                    conn.token_expires_at && new Date(conn.token_expires_at) > new Date()
                      ? 'bg-green-100 text-green-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {conn.token_expires_at && new Date(conn.token_expires_at) > new Date()
                      ? 'Active'
                      : 'Token Expired'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Metrics Summary */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Metrics (Last 24 Hours)</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries(metricMap).map(([type, statusCounts]) => (
              <div key={type} className="border rounded p-3">
                <p className="text-sm font-medium mb-2">{type.replace(/_/g, ' ')}</p>
                <div className="space-y-1">
                  {statusCounts.success !== undefined && (
                    <p className="text-xs text-green-600">✓ Success: {statusCounts.success}</p>
                  )}
                  {statusCounts.failure !== undefined && (
                    <p className="text-xs text-red-600">✗ Failure: {statusCounts.failure}</p>
                  )}
                  {statusCounts.error !== undefined && (
                    <p className="text-xs text-red-800">⚠ Error: {statusCounts.error}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Errors */}
        {recentErrors.length > 0 && (
          <div className="bg-white rounded-lg shadow-md p-6">
            <h2 className="text-xl font-semibold mb-4">Recent Errors</h2>
            <div className="space-y-3">
              {recentErrors.map((error) => (
                <div key={error.id} className="border-l-4 border-red-500 pl-4 py-2">
                  <p className="font-medium text-sm">{error.metric_type}</p>
                  {error.integration && (
                    <p className="text-xs text-gray-600">Integration: {error.integration}</p>
                  )}
                  {error.error_message && (
                    <p className="text-xs text-red-600 mt-1">{error.error_message}</p>
                  )}
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(error.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
