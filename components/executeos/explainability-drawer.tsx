/**
 * PHASE 8: Explainability Drawer UI Component
 * 
 * Collapsed by default, shows:
 * - Why this decision was made
 * - What alternatives were considered
 * - What risks were avoided
 * - What uncertainty remains
 */

'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, Info } from 'lucide-react'

interface ExplainabilityData {
  decision: string
  reasoning: string
  alternatives: Array<{
    option: string
    whyNot: string
  }>
  risksAvoided: string[]
  uncertainty: string[]
  confidence: number
}

interface ExplainabilityDrawerProps {
  data: ExplainabilityData
  className?: string
}

export function ExplainabilityDrawer({ data, className = '' }: ExplainabilityDrawerProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <div className={`border-t border-gray-200 dark:border-gray-700 ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between p-3 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Info className="w-4 h-4" />
          <span>Why this approach?</span>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4" />
        ) : (
          <ChevronDown className="w-4 h-4" />
        )}
      </button>

      {isOpen && (
        <div className="p-4 bg-gray-50 dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700">
          <div className="space-y-4 text-sm">
            {/* Decision Reasoning */}
            <div>
              <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                Why this decision?
              </h4>
              <p className="text-gray-700 dark:text-gray-300">{data.reasoning}</p>
            </div>

            {/* Alternatives */}
            {data.alternatives.length > 0 && (
              <div>
                <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                  Alternatives considered
                </h4>
                <ul className="space-y-2">
                  {data.alternatives.map((alt, i) => (
                    <li key={i} className="text-gray-700 dark:text-gray-300">
                      <span className="font-medium">{alt.option}</span>
                      <span className="text-gray-500 dark:text-gray-400"> — {alt.whyNot}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Risks Avoided */}
            {data.risksAvoided.length > 0 && (
              <div>
                <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                  Risks avoided
                </h4>
                <ul className="space-y-1">
                  {data.risksAvoided.map((risk, i) => (
                    <li key={i} className="text-gray-700 dark:text-gray-300">
                      • {risk}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Uncertainty */}
            {data.uncertainty.length > 0 && (
              <div>
                <h4 className="font-medium text-gray-900 dark:text-gray-100 mb-2">
                  Uncertainty
                </h4>
                <p className="text-gray-600 dark:text-gray-400 mb-2">
                  I'm not 100% certain about:
                </p>
                <ul className="space-y-1">
                  {data.uncertainty.map((uncertainty, i) => (
                    <li key={i} className="text-gray-700 dark:text-gray-300">
                      • {uncertainty}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Confidence */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-gray-700 dark:text-gray-300">Confidence</span>
                <span className="font-medium text-gray-900 dark:text-gray-100">
                  {Math.round(data.confidence * 100)}%
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-blue-600 dark:bg-blue-500 h-2 rounded-full transition-all"
                  style={{ width: `${data.confidence * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
