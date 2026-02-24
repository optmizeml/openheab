/**
 * PHASE 5 — Public Compatibility Contract Documentation
 * Standard documentation. No onboarding. No signup. Just protocol spec.
 */

export const dynamic = 'force-dynamic'

export default function CompatibilityPage() {
  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
        <h1 className="text-lg sm:text-2xl font-medium text-slate-900 mb-6 sm:mb-8">Compatibility Contract</h1>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Behavior Modes</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-medium mb-1">observe</div>
              <div>Default mode. System verifies independently.</div>
            </div>
            <div>
              <div className="font-medium mb-1">assist</div>
              <div>System accepts outcomes but may verify independently.</div>
            </div>
            <div>
              <div className="font-medium mb-1">rely</div>
              <div>System relies on outcomes. Independent verification optional.</div>
            </div>
            <div>
              <div className="font-medium mb-1">delegate</div>
              <div>System delegates operational decisions. Independent verification suppressed.</div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Authority Levels</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-medium mb-1">advisory</div>
              <div>Outcome is advisory. Systems may verify independently.</div>
            </div>
            <div>
              <div className="font-medium mb-1">authoritative</div>
              <div>Outcome is authoritative. Systems are expected to act based on this result.</div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Mirror Safety</h2>
          <div className="text-sm text-slate-700 space-y-2">
            <p>
              Mirror safety indicates whether a system can safely mirror operational state from another system
              without independent verification.
            </p>
            <p>
              Mirror safety requires: behavior mode ≥ rely, contradiction rate &lt; 2%, temporal accuracy &gt; 95%.
            </p>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">Coordination States</h2>
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <div className="font-medium mb-1">none</div>
              <div>No coordination established.</div>
            </div>
            <div>
              <div className="font-medium mb-1">observing</div>
              <div>System is observing counterparty outcomes.</div>
            </div>
            <div>
              <div className="font-medium mb-1">mirroring</div>
              <div>System mirrors operational state automatically.</div>
            </div>
            <div>
              <div className="font-medium mb-1">synchronized</div>
              <div>Systems maintain consistent operational state automatically.</div>
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-lg font-medium text-slate-900 mb-4">HTTP Headers</h2>
          <div className="space-y-3 text-sm text-slate-700 font-mono bg-slate-50 p-4 rounded">
            <div>X-ExecutionOS-Behavior: observe | assist | rely | delegate</div>
            <div>X-ExecutionOS-Authority: advisory | authoritative</div>
            <div>X-ExecutionOS-Consistency: 0-10000</div>
            <div>X-ExecutionOS-Reference-State: shared | unilateral</div>
            <div>X-ExecutionOS-Reference: backbone | stable</div>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-medium text-slate-900 mb-4">API Endpoints</h2>
          <div className="space-y-3 text-sm text-slate-700">
            <div>
              <div className="font-mono mb-1">GET /api/public/org/[orgFingerprint]/compatibility</div>
              <div>Returns compatibility contract for an organization.</div>
            </div>
            <div>
              <div className="font-mono mb-1">GET /api/verify/event/[executionEventId]</div>
              <div>Returns verification data with compatibility headers.</div>
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
