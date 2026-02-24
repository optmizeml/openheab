/**
 * V11 — Proof / Share Section
 */

import { CopyReferenceBlock } from './CopyReferenceBlock'

export function LandingProof() {
  return (
    <section className="py-16">
      <div className="max-w-4xl mx-auto px-4">
        <h2 className="text-3xl font-bold text-slate-900 mb-8 text-center">
          Proof built in.
        </h2>
        <p className="text-center text-slate-700 mb-8 max-w-2xl mx-auto">
          Every meaningful action generates a reference you can share.
        </p>
        <div className="max-w-2xl mx-auto mb-6">
          <CopyReferenceBlock reference="openheab://ref/abc123" />
        </div>
        <p className="text-center text-slate-600 text-sm">
          Or a public verification link.
        </p>
      </div>
    </section>
  )
}
