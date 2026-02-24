/**
 * PUBLIC PROTOCOL PAGE — Factual protocol specification (no onboarding, no sales)
 */

export default function ProtocolPage() {
  return (
    <div className="min-h-screen bg-white p-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <h1 className="text-2xl font-normal text-slate-900">ExecutionOS Protocol</h1>

        <section>
          <h2 className="text-lg font-normal text-slate-900 mb-4">Reference Specification</h2>
          <p className="text-sm text-slate-600 mb-2">
            ExecutionOS uses machine-readable reference blocks to identify operational outcomes.
          </p>
          <p className="text-sm text-slate-600 mb-2">
            Format: <code className="font-mono text-xs bg-slate-100 px-1">executionos://ref/v1/[executionEventId]</code>
          </p>
          <p className="text-sm text-slate-600">
            References are immutable and verifiable via <code className="font-mono text-xs bg-slate-100 px-1">/api/public/reference/[id]</code>
          </p>
        </section>

        <section>
          <h2 className="text-lg font-normal text-slate-900 mb-4">Compatibility Contract</h2>
          <p className="text-sm text-slate-600 mb-2">
            Systems coordinate via HTTP headers:
          </p>
          <ul className="text-sm text-slate-600 space-y-1 ml-4 list-disc">
            <li><code className="font-mono text-xs bg-slate-100 px-1">X-ExecutionOS-Behavior</code>: observe, assist, rely, delegate</li>
            <li><code className="font-mono text-xs bg-slate-100 px-1">X-ExecutionOS-Authority</code>: advisory, authoritative</li>
            <li><code className="font-mono text-xs bg-slate-100 px-1">X-ExecutionOS-Consistency</code>: 0-100</li>
            <li><code className="font-mono text-xs bg-slate-100 px-1">X-ExecutionOS-Ext-Version</code>: extension version</li>
            <li><code className="font-mono text-xs bg-slate-100 px-1">X-ExecutionOS-Ext-Proto</code>: protocol version</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-normal text-slate-900 mb-4">Mirror Safety</h2>
          <p className="text-sm text-slate-600 mb-2">
            Mirror workers propagate references with deduplication and verification.
          </p>
          <p className="text-sm text-slate-600 mb-2">
            Propagation modes: <code className="font-mono text-xs bg-slate-100 px-1">echo</code>, <code className="font-mono text-xs bg-slate-100 px-1">summary</code>, <code className="font-mono text-xs bg-slate-100 px-1">strict</code>
          </p>
          <p className="text-sm text-slate-600">
            Strict mode requires behavior ≥ assist or consistency ≥ 95%.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-normal text-slate-900 mb-4">Coordination Levels</h2>
          <p className="text-sm text-slate-600 mb-2">
            Systems coordinate at increasing levels:
          </p>
          <ul className="text-sm text-slate-600 space-y-1 ml-4 list-disc">
            <li><strong>none</strong>: No coordination</li>
            <li><strong>observing</strong>: Reading references</li>
            <li><strong>mirroring</strong>: Propagating references</li>
            <li><strong>synchronized</strong>: Shared reference state</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-normal text-slate-900 mb-4">Machine-Readable Spec</h2>
          <p className="text-sm text-slate-600 mb-2">
            <code className="font-mono text-xs bg-slate-100 px-1">GET /api/public/protocol</code> returns versioned protocol metadata.
          </p>
        </section>
      </div>
    </div>
  )
}
