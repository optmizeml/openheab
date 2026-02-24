/**
 * V11 — How It Works Section
 */

export function LandingHowItWorks() {
  return (
    <section id="how-it-works" className="py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-12 text-center">
          OpenHeab handles it.
        </h2>
        <div className="grid md:grid-cols-4 gap-8">
          <div className="text-center">
            <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center text-xl font-bold mx-auto mb-4">
              1
            </div>
            <p className="text-slate-700 font-medium">You say what you want.</p>
          </div>
          <div className="text-center">
            <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center text-xl font-bold mx-auto mb-4">
              2
            </div>
            <p className="text-slate-700 font-medium">It runs safely through your real systems.</p>
          </div>
          <div className="text-center">
            <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center text-xl font-bold mx-auto mb-4">
              3
            </div>
            <p className="text-slate-700 font-medium">It asks once if needed.</p>
          </div>
          <div className="text-center">
            <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center text-xl font-bold mx-auto mb-4">
              4
            </div>
            <p className="text-slate-700 font-medium">It keeps it handled from then on.</p>
          </div>
        </div>
        <p className="text-center text-slate-600 mt-12 max-w-xl mx-auto">
          No dashboards to build. No workflows to manage.
        </p>
      </div>
    </section>
  )
}
