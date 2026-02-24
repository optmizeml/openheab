/**
 * Dev Trace Panel
 * 
 * PHASE 0: View and replay turn traces
 */

'use client'

import { useState, useEffect } from 'react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export default function DevTracePage() {
  const [traces, setTraces] = useState<any[]>([])
  const [selectedTrace, setSelectedTrace] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadTraces()
  }, [])

  const loadTraces = async () => {
    try {
      const response = await fetch('/api/dev/trace?limit=50')
      const data = await response.json()
      setTraces(data.traces || [])
    } catch (error) {
      console.error('Failed to load traces:', error)
    } finally {
      setLoading(false)
    }
  }

  const loadTrace = async (requestId: string) => {
    try {
      const response = await fetch(`/api/dev/trace?requestId=${requestId}`)
      const trace = await response.json()
      setSelectedTrace(trace)
    } catch (error) {
      console.error('Failed to load trace:', error)
    }
  }

  const replayTrace = async (requestId: string) => {
    try {
      const response = await fetch('/api/dev/replay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, seed: Date.now() }),
      })
      const result = await response.json()
      alert(`Replay complete. Check console for details.`)
      console.log('Replay result:', result)
    } catch (error) {
      console.error('Failed to replay trace:', error)
    }
  }

  if (loading) {
    return <div className="p-8">Loading traces...</div>
  }

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Turn Traces</h1>
      
      <div className="grid grid-cols-2 gap-6">
        <div>
          <h2 className="text-lg font-semibold mb-4">Recent Traces ({traces.length})</h2>
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {traces.map((trace) => (
              <Card
                key={trace.requestId}
                className="p-4 cursor-pointer hover:bg-slate-50"
                onClick={() => loadTrace(trace.requestId)}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="font-mono text-xs text-slate-500 mb-1">
                      {trace.requestId.substring(0, 20)}...
                    </div>
                    <div className="text-sm font-medium mb-1">
                      {trace.input.message.substring(0, 60)}...
                    </div>
                    <div className="flex gap-2 text-xs">
                      <span className={`px-2 py-1 rounded ${
                        trace.intentMode === 'THINK' ? 'bg-blue-100' :
                        trace.intentMode === 'PREPARE' ? 'bg-yellow-100' :
                        'bg-green-100'
                      }`}>
                        {trace.intentMode || 'unknown'}
                      </span>
                      <span className="text-slate-500">
                        {trace.timings.total_ms}ms
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                      e.stopPropagation()
                      replayTrace(trace.requestId)
                    }}
                  >
                    Replay
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </div>

        <div>
          <h2 className="text-lg font-semibold mb-4">Trace Details</h2>
          {selectedTrace ? (
            <Card className="p-4">
              <pre className="text-xs overflow-auto max-h-[600px]">
                {JSON.stringify(selectedTrace, null, 2)}
              </pre>
            </Card>
          ) : (
            <Card className="p-4 text-slate-500">
              Select a trace to view details
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
