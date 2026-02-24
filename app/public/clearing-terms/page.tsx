/**
 * ExecutionOS v2.3 — Clearing terms. Plain legal explanation. No marketing.
 */

export default function ClearingTermsPage() {
  return (
    <main className="min-h-screen p-4 sm:p-8 max-w-2xl mx-auto font-sans text-slate-800">
      <h1 className="text-lg sm:text-xl font-semibold mb-4">ExecutionOS Clearing — Terms</h1>
      <section className="space-y-4 text-sm leading-relaxed">
        <p>
          ExecutionOS is advisory. It provides deterministic signals derived from canonical events,
          causal links, and historical convergence. It does not guarantee the correctness of any
          external system or the accuracy of data submitted by third parties.
        </p>
        <p>
          No guarantee of external system correctness. Outcomes and policy signals are computed
          from data ingested via connectors and from usage of the clearing API. ExecutionOS does
          not verify the truth of that data off-platform.
        </p>
        <p>
          Deterministic replayability. Given the same inputs and append-only event history,
          recomputation of drift, reliance, and policy is deterministic. Export and replay
          endpoints allow external systems to reconstruct or verify state without relying on
          ExecutionOS as sole source of truth.
        </p>
      </section>
    </main>
  )
}
