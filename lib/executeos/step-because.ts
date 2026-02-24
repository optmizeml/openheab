/**
 * Step "because" microcopy: short reason from intent + step title for timeline/trace.
 * No secrets/PII (emails, tokens, keys stripped).
 */

const PII_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|token|password|secret|api[_-]?key|bearer\s+\w+/gi

function sanitize(s: string, maxLen: number): string {
  if (!s || typeof s !== 'string') return ''
  let out = s.replace(PII_PATTERN, '[redacted]').replace(/\s+/g, ' ').trim()
  if (out.length > maxLen) out = out.slice(0, maxLen) + '…'
  return out
}

/**
 * Build "Because: &lt;short reason&gt;" from intent (parsedGoal) + step title.
 * Safe for UI (no secrets/PII).
 */
export function buildStepBecauseLine(
  parsedGoal: string | null | undefined,
  stepTitle: string | null | undefined
): string {
  const intent = sanitize(parsedGoal ?? '', 50)
  const step = sanitize(stepTitle ?? '', 60)
  if (!intent && !step) return ''
  if (!step) return `Because: ${intent}`
  if (!intent) return `Because: ${step}`
  return `Because: ${intent} → ${step}`
}
