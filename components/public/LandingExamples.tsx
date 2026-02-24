/**
 * V11 — Examples Section (3 Cards)
 */

export function LandingExamples() {
  return (
    <section className="bg-slate-50 py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-12 text-center">
          Real examples
        </h2>
        <div className="grid md:grid-cols-3 gap-6">
          {/* Example A: Billing */}
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-3">Billing alignment</h3>
            <p className="text-sm text-slate-600 mb-4">
              <span className="font-medium">You:</span> "Fix billing drift."
            </p>
            <p className="text-sm text-slate-600">
              <span className="font-medium">System:</span> Detects mismatch → requests one approval → resolves → verifies alignment → gives proof.
            </p>
          </div>

          {/* Example B: Inbox */}
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-3">Inbox cleanup</h3>
            <p className="text-sm text-slate-600 mb-4">
              <span className="font-medium">You:</span> "Clean my inbox."
            </p>
            <p className="text-sm text-slate-600">
              <span className="font-medium">System:</span> Works in active tab → archives safely → stops if layout changes → never touches passwords.
            </p>
          </div>

          {/* Example C: Dev workspace */}
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <h3 className="font-semibold text-slate-900 mb-3">Dev workspace</h3>
            <p className="text-sm text-slate-600 mb-4">
              <span className="font-medium">You:</span> "Fix failing tests."
            </p>
            <p className="text-sm text-slate-600">
              <span className="font-medium">System:</span> Runs allowlisted commands only → confirmation for code changes → stays inside repo.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
