/**
 * ZERO-TOUCH EXECUTION CONNECTORS — Connect Button Component
 * 
 * Button to initiate OAuth flow or API key entry.
 */

'use client'

interface ConnectButtonProps {
  systemName: string
  organizationId: string
  label?: string
  onConnect?: () => void
}

export default function ConnectButton({
  systemName,
  organizationId,
  label = 'Connect',
  onConnect,
}: ConnectButtonProps) {
  const handleConnect = () => {
    if (onConnect) {
      onConnect()
    }

    // Redirect to OAuth start
    const baseUrl = window.location.origin
    const connectUrl = `${baseUrl}/api/connectors/${systemName}/start?org=${organizationId}`
    window.location.href = connectUrl
  }

  return (
    <button
      onClick={handleConnect}
      className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded hover:bg-blue-700"
    >
      {label}
    </button>
  )
}
