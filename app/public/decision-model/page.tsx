/**
 * Decision Model Documentation
 * 
 * Explains how decisions are derived, why they are conservative, and when to trust them.
 * Factual only - no persuasion language.
 */

export default function DecisionModelPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-8">ExecutionOS Decision Model</h1>

      <div className="space-y-8 text-slate-700">
        <section>
          <h2 className="text-xl font-semibold mb-4">Decision Types</h2>
          <div className="space-y-4">
            <div>
              <h3 className="font-medium mb-2">accept</h3>
              <p className="text-sm mb-2">
                Safe to accept without verification. Only returned when:
              </p>
              <ul className="list-disc list-inside text-sm space-y-1 ml-4">
                <li>Behavior mode is "delegate"</li>
                <li>Mirror safety check passes</li>
                <li>No conflicts detected</li>
                <li>High consistency (≥0.95)</li>
              </ul>
            </div>

            <div>
              <h3 className="font-medium mb-2">accept_with_monitoring</h3>
              <p className="text-sm mb-2">
                Safe to accept but monitor for changes. Returned when:
              </p>
              <ul className="list-disc list-inside text-sm space-y-1 ml-4">
                <li>Behavior mode is "rely"</li>
                <li>High consistency (≥0.95)</li>
                <li>No conflicts detected</li>
              </ul>
            </div>

            <div>
              <h3 className="font-medium mb-2">verify_manually</h3>
              <p className="text-sm mb-2">
                Default decision. Requires manual verification. Returned when:
              </p>
              <ul className="list-disc list-inside text-sm space-y-1 ml-4">
                <li>Behavior mode is "assist" or "observe"</li>
                <li>Insufficient history for stronger decision</li>
              </ul>
            </div>

            <div>
              <h3 className="font-medium mb-2">reject</h3>
              <p className="text-sm mb-2">
                Do not accept. Returned when:
              </p>
              <ul className="list-disc list-inside text-sm space-y-1 ml-4">
                <li>Conflict detected</li>
                <li>Low consistency (&lt;0.8)</li>
                <li>Safety checks fail</li>
              </ul>
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Decision Rules</h2>
          <div className="bg-slate-50 p-4 rounded text-sm font-mono">
            <div className="mb-2">delegate + mirror_safe → accept</div>
            <div className="mb-2">rely + high consistency → accept_with_monitoring</div>
            <div className="mb-2">assist → verify_manually</div>
            <div className="mb-2">observe → verify_manually</div>
            <div>conflict OR low accuracy → reject</div>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Why Decisions Are Conservative</h2>
          <div className="space-y-3 text-sm">
            <p>
              ExecutionOS errs on the side of caution. A decision of "accept" requires multiple
              independent safety checks to pass simultaneously.
            </p>
            <p>
              Decisions never exceed finality level. An event with "soft" finality will never
              receive a stronger decision than one with "irreversible" finality, all else equal.
            </p>
            <p>
              Conflicts immediately downgrade decisions to "reject", regardless of other factors.
            </p>
            <p>
              Low consistency (&lt;0.8) results in "reject" to prevent accepting unreliable outcomes.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">When to Trust Decisions</h2>
          <div className="space-y-3 text-sm">
            <p>
              <strong>accept:</strong> Safe to trust when authority is "authoritative" and
              safe_until timestamp is in the future.
            </p>
            <p>
              <strong>accept_with_monitoring:</strong> Safe to trust but re-validate using
              /api/public/decision/[id]/validate endpoint periodically.
            </p>
            <p>
              <strong>verify_manually:</strong> Always verify before accepting. Decision provides
              advisory information only.
            </p>
            <p>
              <strong>reject:</strong> Do not accept. Decision indicates safety concerns.
            </p>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Authority Levels</h2>
          <div className="space-y-2 text-sm">
            <div>
              <strong>authoritative:</strong> Decision is backed by delegate or rely behavior mode.
              Safe to trust.
            </div>
            <div>
              <strong>strong:</strong> Decision is backed by high consistency and reliable history.
              Generally safe to trust.
            </div>
            <div>
              <strong>advisory:</strong> Decision provides guidance but requires verification.
            </div>
            <div>
              <strong>none:</strong> Decision indicates rejection. Do not trust.
            </div>
          </div>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Cache Validation</h2>
          <p className="text-sm mb-2">
            Use conditional headers to avoid polling:
          </p>
          <div className="bg-slate-50 p-4 rounded text-sm font-mono space-y-1">
            <div>If-Decision-Match: accept</div>
            <div>If-Decision-Not-Before: &lt;timestamp&gt;</div>
          </div>
          <p className="text-sm mt-2">
            Returns 304 Not Changed if decision unchanged, 409 Changed if downgraded,
            or 200 New if upgraded.
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Recommended TTL</h2>
          <p className="text-sm">
            Each decision includes recommended_ttl_seconds. This indicates how long the decision
            can be safely cached. Use X-ExecutionOS-Invalidate-After header from reference
            endpoint for automatic cache hints.
          </p>
        </section>
      </div>
    </div>
  )
}
