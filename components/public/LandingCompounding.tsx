/**
 * V11 — Compounding Magic Section
 */

export function LandingCompounding() {
  return (
    <section className="bg-slate-50 py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-8 text-center">
          It gets quieter over time.
        </h2>
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <p className="text-slate-700">
              <span className="font-medium">First time:</span> asks for approval.
            </p>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <p className="text-slate-700">
              <span className="font-medium">Third time:</span> handles automatically.
            </p>
          </div>
          <div className="bg-white rounded-lg border border-slate-200 p-6">
            <p className="text-slate-700">
              <span className="font-medium">Tenth time:</span> you forget it was even a task.
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}
