/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Events Table Component
 * 
 * Table showing connector events for audit.
 */

'use client'

interface ConnectorEvent {
  id: string
  connection_id: string
  event_type: string
  detail_json: Record<string, unknown>
  created_at: string
}

interface Connection {
  id: string
  system_name: string
}

interface EventsTableProps {
  events: ConnectorEvent[]
  connections: Connection[]
}

export default function EventsTable({ events, connections }: EventsTableProps) {
  const getSystemName = (connectionId: string): string => {
    const conn = connections.find((c) => c.id === connectionId)
    return conn?.system_name || 'unknown'
  }

  const formatEventType = (eventType: string): string => {
    return eventType
      .split('_')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  }

  if (events.length === 0) {
    return (
      <div className="bg-white border border-gray-200 rounded-lg p-8 text-center text-gray-500">
        No events yet
      </div>
    )
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
      <table className="min-w-full divide-y divide-gray-200">
        <thead className="bg-gray-50">
          <tr>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Time
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              System
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Event
            </th>
            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
              Details
            </th>
          </tr>
        </thead>
        <tbody className="bg-white divide-y divide-gray-200">
          {events.map((event) => (
            <tr key={event.id}>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                {new Date(event.created_at).toLocaleString()}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                {getSystemName(event.connection_id)}
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">
                {formatEventType(event.event_type)}
              </td>
              <td className="px-6 py-4 text-sm text-gray-500">
                {event.detail_json?.error ? (
                  <span className="text-red-600">{String(event.detail_json.error)}</span>
                ) : event.detail_json?.action ? (
                  <span>{String(event.detail_json.action)}</span>
                ) : (
                  <span className="text-gray-400">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
