/**
 * V11 — Pain / Relatability Section
 */

export function LandingPain() {
  return (
    <section className="bg-slate-50 py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-8 text-center">
          Still doing this?
        </h2>
        <ul className="space-y-4 max-w-2xl mx-auto">
          <li className="flex items-start gap-3">
            <span className="text-slate-400 mt-1">•</span>
            <span className="text-slate-700">Checking billing to see what broke</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="text-slate-400 mt-1">•</span>
            <span className="text-slate-700">Cleaning inbox manually</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="text-slate-400 mt-1">•</span>
            <span className="text-slate-700">Closing tickets one-by-one</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="text-slate-400 mt-1">•</span>
            <span className="text-slate-700">Fixing the same dev issue again</span>
          </li>
          <li className="flex items-start gap-3">
            <span className="text-slate-400 mt-1">•</span>
            <span className="text-slate-700">Re-explaining tasks to tools repeatedly</span>
          </li>
        </ul>
        <p className="text-center text-lg font-medium text-slate-900 mt-8">
          That's not automation. That's babysitting.
        </p>
      </div>
    </section>
  )
}
