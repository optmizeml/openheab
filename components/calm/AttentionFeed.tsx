/**
 * Calm design — Filtered activity feed. Last N events. Attention-filtered.
 */

export interface FeedItem {
  id: string
  human_summary?: string | null
  created_at?: string | null
  status?: string | null
}

export function AttentionFeed({
  items,
  max = 20,
  emptyMessage = 'No activity yet.',
}: {
  items: FeedItem[]
  max?: number
  emptyMessage?: string
}) {
  const list = items.slice(0, max)
  return (
    <div className="space-y-2">
      {list.length === 0 ? (
        <p className="text-sm text-slate-500">{emptyMessage}</p>
      ) : (
        list.map((ev) => (
          <div
            key={ev.id}
            className="rounded border border-slate-100 bg-slate-50 p-2 text-sm text-slate-700"
          >
            {ev.human_summary ?? '—'}
          </div>
        ))
      )}
    </div>
  )
}
