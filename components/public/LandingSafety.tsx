/**
 * V11 — Safety Differentiator Section
 */

export function LandingSafety() {
  return (
    <section className="py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-12 text-center">
          No hidden actions. Ever.
        </h2>
        <div className="grid md:grid-cols-2 gap-8">
          <div>
            <h3 className="font-semibold text-slate-900 mb-4">Other tools</h3>
            <ul className="space-y-2 text-slate-600">
              <li>• Unpredictable</li>
              <li>• Multi-step guessing</li>
              <li>• Unclear outcomes</li>
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900 mb-4">OpenHeab</h3>
            <ul className="space-y-2 text-slate-600">
              <li>• One step at a time</li>
              <li>• Approval when needed</li>
              <li>• Verifiable outcomes</li>
              <li>• Shareable proof</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
