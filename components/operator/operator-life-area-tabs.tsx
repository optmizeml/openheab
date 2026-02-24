'use client'

import { useState } from 'react'
import Link from 'next/link'

const TABS = ['Work', 'Finance', 'Support', 'Personal'] as const

export interface IntentStatusItem {
  intent_id: string
  subject_type: string
  state: string
  stability_score?: number
  interruptions_count?: number
  life_area_name?: string
}

export function OperatorLifeAreaTabs({
  statuses,
  interruptions,
  activeIntents,
  pendingApprovalsCount,
}: {
  statuses: IntentStatusItem[]
  interruptions: IntentStatusItem[]
  activeIntents: IntentStatusItem[]
  pendingApprovalsCount: number
}) {
  const [selected, setSelected] = useState<string>('all')

  const filterByLifeArea = (list: IntentStatusItem[]) => {
    if (selected === 'all') return list
    return list.filter((s) => {
      const area = s.life_area_name ?? 'Work'
      if (selected === 'Finance') return area === 'Finance' || area === 'Revenue'
      return area === selected
    })
  }

  const filteredInterruptions = filterByLifeArea(interruptions)
  const filteredActive = filterByLifeArea(activeIntents)

  return (
    <>
      <div className="mb-3 flex gap-1 rounded-md border border-slate-200 p-1" role="tablist">
        <button
          type="button"
          onClick={() => setSelected('all')}
          className={`flex-1 rounded px-2 py-1.5 text-xs font-medium ${
            selected === 'all' ? 'bg-slate-200 text-slate-900' : 'text-slate-600'
          }`}
          role="tab"
        >
          All
        </button>
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setSelected(tab)}
            className={`flex-1 rounded px-2 py-1.5 text-xs font-medium ${
              selected === tab ? 'bg-slate-200 text-slate-900' : 'text-slate-600'
            }`}
            role="tab"
          >
            {tab}
          </button>
        ))}
      </div>
      {pendingApprovalsCount > 0 && (
        <section className="mb-4">
          <Link
            href="/approvals"
            className="block rounded border border-slate-200 p-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Resolve interruption
            <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-xs">{pendingApprovalsCount}</span>
          </Link>
        </section>
      )}
      {filteredInterruptions.length > 0 && (
        <section className="mb-4">
          <ul className="space-y-2">
            {filteredInterruptions.map((s) => (
              <li key={s.intent_id}>
                <Link
                  href={`/app/operator/intent/${s.intent_id}`}
                  className="block rounded border border-slate-200 p-3 text-sm text-slate-800 hover:bg-slate-50"
                >
                  {s.subject_type} — {s.state}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {filteredActive.length > 0 && filteredInterruptions.length === 0 && (
        <section>
          <ul className="space-y-2">
            {filteredActive.map((s) => (
              <li key={s.intent_id}>
                <Link
                  href={`/app/operator/intent/${s.intent_id}`}
                  className="block rounded border border-slate-200 p-3 text-sm text-slate-800 hover:bg-slate-50"
                >
                  {s.subject_type} — {s.state} — {Math.round((s.stability_score ?? 0) * 100)}%
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
