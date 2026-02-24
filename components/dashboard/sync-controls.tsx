'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export function SyncControls() {
  const router = useRouter()
  const [loading, setLoading] = useState<Record<string, boolean>>({})

  const handleSync = async (type: 'gmail' | 'slack' | 'calendar' | 'daily-plan') => {
    setLoading({ ...loading, [type]: true })

    try {
      const endpoint = type === 'daily-plan' 
        ? '/api/daily-plan/generate'
        : `/api/${type}/sync`

      const response = await fetch(endpoint, {
        method: 'POST',
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Sync failed')
      }

      router.refresh()
    } catch (err: any) {
      alert(`Error syncing ${type}: ${err.message || err}`)
    } finally {
      setLoading({ ...loading, [type]: false })
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-md p-4 mb-6">
      <h3 className="text-lg font-semibold mb-3">Manual Sync</h3>
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => handleSync('gmail')}
          disabled={loading.gmail}
          className="px-4 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:opacity-50"
        >
          {loading.gmail ? 'Syncing...' : 'Sync Gmail'}
        </button>
        <button
          onClick={() => handleSync('slack')}
          disabled={loading.slack}
          className="px-4 py-2 bg-purple-600 text-white text-sm rounded hover:bg-purple-700 disabled:opacity-50"
        >
          {loading.slack ? 'Syncing...' : 'Sync Slack'}
        </button>
        <button
          onClick={() => handleSync('calendar')}
          disabled={loading.calendar}
          className="px-4 py-2 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:opacity-50"
        >
          {loading.calendar ? 'Syncing...' : 'Sync Calendar'}
        </button>
        <button
          onClick={() => handleSync('daily-plan')}
          disabled={loading['daily-plan']}
          className="px-4 py-2 bg-orange-600 text-white text-sm rounded hover:bg-orange-700 disabled:opacity-50"
        >
          {loading['daily-plan'] ? 'Generating...' : 'Generate Daily Plan'}
        </button>
      </div>
    </div>
  )
}
