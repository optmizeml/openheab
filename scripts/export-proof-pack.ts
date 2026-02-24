#!/usr/bin/env tsx
/**
 * Proof pack exporter (Phase 11 + 15).
 * Combines REAL_EXECUTION_REPORT, proof anchors, and 1-page summary into PROOF_PACK.md.
 * When LAUNCH_REQUIRE_PROOF=1 (default for launch): requires gmail + calendar + billing anchors or exits 1.
 */

import { existsSync, readFileSync } from 'fs'
import { writeFileSync } from 'fs'
import { join } from 'path'

const PROOF_PACK_PATH = join(process.cwd(), 'PROOF_PACK.md')
const REQUIRE_ANCHORS = process.env.REQUIRE_ANCHORS === '1' || process.argv.includes('--require-anchors')
const LAUNCH_REQUIRE_PROOF = process.env.LAUNCH_REQUIRE_PROOF !== '0' && (process.env.LAUNCH_REQUIRE_PROOF === '1' || process.argv.includes('--launch-require-proof'))

function main() {
  const lines: string[] = []
  const generatedAt = new Date().toISOString()
  lines.push('# Proof Pack — Investor-Grade Execution Evidence')
  lines.push('')
  lines.push(`Generated: ${generatedAt}`)
  lines.push('')
  lines.push('## 1-Page Summary')
  lines.push('')
  lines.push('| Check | Status | Anchor / ID |')
  lines.push('|-------|--------|-------------|')

  const candidates = [
    join(process.cwd(), 'REAL_EXECUTION_REPORT.prod.md'),
    join(process.cwd(), 'REAL_EXECUTION_REPORT.staging.md'),
    join(process.cwd(), 'REAL_EXECUTION_REPORT.md'),
  ]
  let reportContent = ''
  let reportPath = ''
  for (const p of candidates) {
    if (existsSync(p)) {
      reportContent = readFileSync(p, 'utf-8')
      reportPath = p
      lines.push(`| Real execution report | ✅ | \`${p.split('/').pop()}\` |`)
      break
    }
  }
  if (!reportContent) {
    lines.push('| Real execution report | ⏳ | Run \`REAL_SERVICES=1 npm run test:real-services -- --target=staging\` |')
  }

  const hasProofAnchorsSection = reportContent.includes('## Proof Anchors')
  const hasGmailAnchor = /gmailMessageId|gmailDraftId/i.test(reportContent)
  const hasCalendarAnchor = /calendarEventId/i.test(reportContent)
  const hasBillingAnchor = /stripeEventId|creditsLedgerEntryId|usageEventId|billing.*anchor/i.test(reportContent)
  const anchorsSkipped = reportContent.includes('SKIPPED') && reportContent.includes('Proof Anchors')
  const anchorsMissing = reportPath && (!hasProofAnchorsSection || anchorsSkipped || (!hasGmailAnchor && !hasCalendarAnchor))
  const launchProofMissing = LAUNCH_REQUIRE_PROOF && (!hasGmailAnchor || !hasCalendarAnchor || !hasBillingAnchor)

  lines.push(`| Gmail (message/draft ID) | ${hasGmailAnchor ? '✅' : '—'} | ${hasGmailAnchor ? 'In report' : 'Run staging cert with REAL_TEST_*' } |`)
  lines.push(`| Calendar (event ID) | ${hasCalendarAnchor ? '✅' : '—'} | ${hasCalendarAnchor ? 'In report' : 'Run staging cert' } |`)
  lines.push(`| Billing / credits | ${hasBillingAnchor ? '✅' : '—'} | stripeEventId or creditsLedgerEntryId or usageEventId |`)
  lines.push('')
  lines.push('### How to verify')
  lines.push('- **Gmail:** Open Gmail drafts (or sent) and confirm message/draft ID matches report.')
  lines.push('- **Calendar:** Open Google Calendar, find event by ID or summary `[ExecuteOS Staging Cert]`.')
  lines.push('- **Stripe:** Dashboard → Events (test mode); match event ID from receipts.')
  lines.push('')
  lines.push('## Proof Bundle Anchors')
  lines.push('')
  lines.push('When real execution runs, proof bundles must contain:')
  lines.push('- **Gmail:** `proof.id` = message ID; `proof.link` = mail link')
  lines.push('- **Calendar:** `proof.id` = event ID; `proof.link` = calendar event link')
  lines.push('- **Stripe:** session ID or event ID in receipt; link to Stripe dashboard')
  lines.push('')
  lines.push('## Real Execution Report (excerpt)')
  lines.push('')
  if (reportContent) {
    const excerpt = reportContent.split('\n').slice(0, 100).join('\n')
    lines.push('```')
    lines.push(excerpt)
    lines.push('```')
  } else {
    lines.push('*Run `REAL_SERVICES=1 npm run test:real-services -- --target=staging` then re-run `npm run proof:pack`.*')
  }
  lines.push('')
  lines.push('## Screenshots')
  lines.push('')
  lines.push('If available, add paths or links to proof screenshots here.')
  lines.push('')

  writeFileSync(PROOF_PACK_PATH, lines.join('\n'), 'utf-8')
  console.log('Wrote', PROOF_PACK_PATH)

  if (REQUIRE_ANCHORS && anchorsMissing) {
    console.error('Proof pack: anchors missing. Run REAL_SERVICES=1 npm run test:real-services -- --target=staging with REAL_TEST_EMAIL_TO, REAL_TEST_CALENDAR_ID, and REAL_TEST_GOOGLE_REFRESH_TOKEN.')
    process.exit(1)
  }
  if (LAUNCH_REQUIRE_PROOF && launchProofMissing) {
    console.error('LAUNCH_REQUIRE_PROOF=1: proof pack must have gmail + calendar + billing anchors. No proof = no launch.')
    console.error('Run REAL_SERVICES=1 npm run test:real-services -- --target=staging; ensure staging cert writes gmailDraftId, calendarEventId, and a billing anchor (creditsLedgerEntryId or stripeEventId).')
    process.exit(1)
  }
}

main()
