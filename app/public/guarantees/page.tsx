/**
 * Formal Guarantees Document
 * 
 * Static page describing ExecutionOS guarantees.
 * Factual only - no marketing language.
 */

export default function GuaranteesPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-8">ExecutionOS Guarantees</h1>

      <div className="space-y-8 text-slate-700">
        <section>
          <h2 className="text-xl font-semibold mb-4">1. Determinism</h2>
          <p className="mb-2">
            Same inputs produce same state. Given identical subject, finality level, and evidence classification,
            ExecutionOS will produce identical canonical state and hash proofs.
          </p>
          <p className="text-sm text-slate-600">
            Verification: Compare inputs_hash and derived_state_hash from /api/public/reproduce/[executionEventId]
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">2. Idempotency</h2>
          <p className="mb-2">
            Actions execute at most once. Identical execution requests with the same idempotency key will not
            result in duplicate executions.
          </p>
          <p className="text-sm text-slate-600">
            Verification: Check execution_idempotency_keys table for duplicate claims
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">3. Finality Monotonicity</h2>
          <p className="mb-2">
            Irreversible never reverts. Once an execution event is marked as irreversible, it cannot be
            changed to a lower finality level.
          </p>
          <p className="text-sm text-slate-600">
            Verification: Check finality transitions in execution_events table
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">4. Non-Execution Safety</h2>
          <p className="mb-2">
            Assumed or must_rely states never execute. ExecutionOS will never execute actions when the
            operational state is marked as assumed=true or reliance=must_rely.
          </p>
          <p className="text-sm text-slate-600">
            Verification: Check execution_runs table for executions with assumed=true or reliance=must_rely
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">5. Observable Failure</h2>
          <p className="mb-2">
            System never fails silently. All execution failures, blocks, and errors are recorded in
            execution_feed_events with human-readable summaries.
          </p>
          <p className="text-sm text-slate-600">
            Verification: Check execution_feed_events for status='failed' or status='blocked' entries
          </p>
        </section>
      </div>

      <div className="mt-12 pt-8 border-t border-slate-200">
        <h2 className="text-xl font-semibold mb-4">Verification</h2>
        <p className="text-sm text-slate-600 mb-4">
          These guarantees can be verified independently using public endpoints:
        </p>
        <ul className="list-disc list-inside space-y-2 text-sm text-slate-600">
          <li>GET /api/public/reproduce/[executionEventId] - Reproducibility verification</li>
          <li>GET /api/verify/event/[executionEventId] - Event verification</li>
          <li>GET /api/public/reference/[executionEventId] - Reference lookup</li>
        </ul>
      </div>
    </div>
  )
}
