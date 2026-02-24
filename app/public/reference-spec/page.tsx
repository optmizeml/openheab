/**
 * PHASE 5 — Public Reference Protocol Spec
 * Standard documentation. No onboarding. No signup. Just protocol spec.
 */

export const dynamic = 'force-dynamic'

export default function ReferenceSpecPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
        <h1 className="text-lg sm:text-2xl font-medium text-slate-900 mb-6 sm:mb-8">Reference Protocol</h1>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">executionos://ref Format</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-mono mb-2 bg-slate-50 p-2 rounded">executionos://ref/{'{executionEventId}'}.{'{receiptHash}'}</div>
              <div>Machine-readable reference format.</div>
            </div>
            <div>
              <div className="font-mono mb-2 bg-slate-50 p-2 rounded">executionos://ref/{'{executionEventId}'}</div>
              <div>Reference without receipt hash.</div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Human-Readable Format</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-mono mb-2 bg-slate-50 p-2 rounded whitespace-pre-wrap">
{`[Execution Reference]
Event: {executionEventId}
State: {state}
Finality: {finality}
Canonical: {canonical}
Reliance: {reliance}
Verify: {verifyUrl}
Hash: {receiptHash}`}
              </div>
              <div>Full human-readable reference block.</div>
            </div>
            <div>
              <div className="font-mono mb-2 bg-slate-50 p-2 rounded">
                [Execution Reference: {'{executionEventId}'}.{'{hash}'}] Verify: {'{verifyUrl}'}
              </div>
              <div>Compact single-line format.</div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">HTTP Headers</h2>
          <div className="space-y-3 text-sm text-slate-700 font-mono bg-slate-50 p-4 rounded">
            <div>X-ExecutionOS-Ref: executionos://ref/{'{executionEventId}'}</div>
            <div>X-ExecutionOS-Intent: /api/public/intent/{'{intentHash}'}</div>
            <div>X-ExecutionOS-Coordination: advisory | alignable | reservable</div>
            <div>X-ExecutionOS-Conflict-Risk: low | medium | high</div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Public Endpoints</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-mono mb-1">GET /api/public/intent/[intentHash]</div>
              <div>Returns pre-execution intent broadcast.</div>
            </div>
            <div>
              <div className="font-mono mb-1">GET /api/public/receipt/[receiptHash]</div>
              <div>Returns receipt verification payload.</div>
            </div>
            <div>
              <div className="font-mono mb-1">GET /verify/event/[executionEventId]</div>
              <div>Returns operational proof document.</div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Validation Flow</h2>
          <div className="space-y-3 text-sm text-slate-700">
            <div>1. Parse reference from text or header</div>
            <div>2. Extract execution_event_id</div>
            <div>3. Call GET /verify/event/[executionEventId]</div>
            <div>4. Verify signature and hash chain</div>
            <div>5. Check finality and canonical status</div>
            <div>6. Act based on reliance level</div>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-900 mb-4">Embedding</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-medium mb-1">PDF Footer</div>
              <div className="font-mono bg-slate-50 p-2 rounded">Execution Reference: executionos://ref/...</div>
            </div>
            <div>
              <div className="font-medium mb-1">JSON Export</div>
              <div className="font-mono bg-slate-50 p-2 rounded">{`"_execution_reference": "executionos://ref/..."`}</div>
            </div>
            <div>
              <div className="font-medium mb-1">CSV Comment</div>
              <div className="font-mono bg-slate-50 p-2 rounded"># Execution Reference: executionos://ref/...</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
