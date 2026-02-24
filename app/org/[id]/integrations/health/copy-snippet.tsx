'use client'

/**
 * Copy-paste snippet: middleware + SDK authorize for gate mode.
 */

import { useState } from 'react'

interface CopySnippetProps {
  system: string
  workflow: string
  orgId: string
}

export function CopySnippet({ system, workflow, orgId }: CopySnippetProps) {
  const [copied, setCopied] = useState(false)

  const snippet = `// 1) Check requirement and get token (SDK)
const { requirementState } = await client.getRequirementState({
  system: '${system}',
  workflow: '${workflow}',
  orgId: '${orgId}',
})
if (client.shouldUseGateMode(requirementState)) {
  const { token } = await client.authorizeExecution({
    system: '${system}',
    workflow: '${workflow}',
    orgId: '${orgId}',
    subjectType: 'invoice', // or your subject
    subjectFingerprint: req.body.invoiceId,
    intendedAction: 'approve',
  })
  req.headers['X-ExecutionOS-Authorization'] = token
}

// 2) Middleware (Next.js route)
await requireExecutionOSVerification(req, {
  workflow: '${workflow}',
  externalSystem: '${system}',
  subjectType: 'invoice',
  subjectFingerprintFromReq: (r) => r.body?.invoiceId ?? '',
  intendedAction: 'approve',
  behaviorWithoutVerification: 'reject',
  gateMode: true,
  apiKey: process.env.EXECUTIONOS_API_KEY!,
  baseUrl: process.env.EXECUTIONOS_BASE_URL!,
  orgIdFromReq: (r) => r.headers.get('X-Org-Id'),
})`

  const copy = () => {
    navigator.clipboard.writeText(snippet)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="text-xs px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
    >
      {copied ? 'Copied' : 'Copy fix'}
    </button>
  )
}
