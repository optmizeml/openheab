/**
 * Calm design — One-sentence statement card. No jargon.
 */

import type { ReactNode } from 'react'

export function StatementCard({
  statement,
  children,
}: {
  statement: string
  children?: ReactNode
}) {
  return (
    <div className="rounded border border-slate-200 bg-white p-4">
      <p className="text-base text-slate-800">{statement}</p>
      {children ? <div className="mt-3">{children}</div> : null}
    </div>
  )
}
