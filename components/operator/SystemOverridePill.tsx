/**
 * V12.2 — System Override Pill Component
 * Subtle inline option to change system without blocking execution
 */

'use client'

import { useState } from 'react'
import { SystemPickerCard } from './SystemPickerCard'

interface SystemOverridePillProps {
  currentSystem: string
  commandId: string
  overrideOptions: Array<{ id: string; displayName: string }>
  onSystemChange: (systemId: string) => Promise<void>
}

export function SystemOverridePill({
  currentSystem,
  commandId,
  overrideOptions,
  onSystemChange,
}: SystemOverridePillProps) {
  const [showPicker, setShowPicker] = useState(false)

  if (overrideOptions.length <= 1) {
    return null
  }

  return (
    <>
      <div className="mb-2 flex items-center gap-2 text-xs text-slate-600">
        <span>Using {currentSystem}</span>
        <button
          onClick={() => setShowPicker(true)}
          className="text-slate-500 underline hover:text-slate-700"
          type="button"
        >
          Change
        </button>
      </div>
      
      {showPicker && (
        <div className="mb-4">
          <SystemPickerCard
            commandId={commandId}
            options={overrideOptions}
            onSelect={async (systemId) => {
              await onSystemChange(systemId)
              setShowPicker(false)
            }}
          />
        </div>
      )}
    </>
  )
}
