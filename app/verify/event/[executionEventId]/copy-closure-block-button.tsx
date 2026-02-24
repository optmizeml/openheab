'use client'

import React from 'react'

export default function CopyClosureBlockButton({ closureBlock }: { closureBlock: string }) {
  return (
    <button
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(closureBlock)
          // Could add a toast notification here if desired
        } catch (error) {
          console.error('Failed to copy closure block:', error)
        }
      }}
      className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50"
    >
      Copy Closure Block
    </button>
  )
}
