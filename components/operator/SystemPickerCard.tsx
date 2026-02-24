/**
 * V12.1 — System Picker Card Component
 * Clean 1-tap selection UI for multiple systems
 */

'use client'

import { useState } from 'react'

interface SystemOption {
  id: string
  displayName: string
}

interface SystemPickerCardProps {
  commandId: string
  options: SystemOption[]
  onSelect: (systemId: string) => Promise<void>
}

export function SystemPickerCard({ commandId, options, onSelect }: SystemPickerCardProps) {
  const [selected, setSelected] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const handleSelect = async (systemId: string) => {
    if (loading || selected) return

    setSelected(systemId)
    setLoading(true)

    try {
      await onSelect(systemId)
    } catch (e) {
      console.error('[SystemPicker] Selection failed:', e)
      setSelected(null)
    } finally {
      setLoading(false)
    }
  }

  // Max 3 options visible
  const visibleOptions = options.slice(0, 3)

  return (
    <div className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium text-slate-900 mb-3">Which system should I use?</p>
      <div className="flex flex-col gap-2">
        {visibleOptions.map((option) => (
          <button
            key={option.id}
            onClick={() => handleSelect(option.id)}
            disabled={loading || selected !== null}
            className={`px-4 py-2 text-sm font-medium rounded-lg border transition-colors ${
              selected === option.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-900 border-slate-300 hover:bg-slate-50'
            } ${loading || selected !== null ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            {option.displayName}
          </button>
        ))}
      </div>
    </div>
  )
}
