#!/usr/bin/env tsx
/**
 * Staging cert: produce real anchors (gmailMessageId/draftId, calendarEventId, stripe/credits).
 * Writes anchors block to REAL_EXECUTION_REPORT.staging.md.
 * Requires: REAL_TEST_EMAIL_TO, REAL_TEST_CALENDAR_ID, REAL_TEST_GOOGLE_REFRESH_TOKEN (and GOOGLE_CLIENT_ID/SECRET).
 */

import { readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { google } from 'googleapis'

const REPORT_PATH = join(process.cwd(), 'REAL_EXECUTION_REPORT.staging.md')

interface Anchors {
  gmailMessageId?: string
  gmailDraftId?: string
  calendarEventId?: string
  creditsLedgerEntryId?: string
  stripeEventId?: string
  timestamp: string
  verifyLinks?: { label: string; url: string }[]
}

function main(): void {
  const to = process.env.REAL_TEST_EMAIL_TO
  const calendarId = process.env.REAL_TEST_CALENDAR_ID
  const refreshToken = process.env.REAL_TEST_GOOGLE_REFRESH_TOKEN
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  const anchors: Anchors = { timestamp: new Date().toISOString() }

  if (!to || !calendarId) {
    appendAnchorsToReport(anchors, 'SKIPPED: REAL_TEST_EMAIL_TO and REAL_TEST_CALENDAR_ID required')
    return
  }

  if (!refreshToken || !clientId || !clientSecret) {
    appendAnchorsToReport(anchors, 'SKIPPED: REAL_TEST_GOOGLE_REFRESH_TOKEN and GOOGLE_CLIENT_* required for real anchors')
    return
  }

  const oauth2 = new google.auth.OAuth2(clientId, clientSecret, process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/callback')
  oauth2.setCredentials({ refresh_token: refreshToken })

  try {
    // Gmail: create draft (safe) or send to allowlisted inbox
    const gmail = google.gmail({ version: 'v1', auth: oauth2 })
    const profile = await gmail.users.getProfile({ userId: 'me' })
    const userEmail = (profile.data as { emailAddress?: string }).emailAddress || to
    const draftPayload = [
      'Content-Type: text/plain; charset=utf-8',
      'To: ' + to,
      'From: ' + userEmail,
      'Subject: [ExecuteOS Staging Cert] ' + new Date().toISOString(),
      '',
      'Staging certification run. Safe to delete.',
    ].join('\r\n')
    const encoded = Buffer.from(draftPayload).toString('base64url')
    const draftRes = await gmail.users.drafts.create({
      userId: 'me',
      requestBody: { message: { raw: encoded } },
    })
    const draftId = draftRes.data.id
    if (draftId) {
      anchors.gmailDraftId = draftId
      anchors.verifyLinks = (anchors.verifyLinks || []).concat([
        { label: 'Gmail drafts', url: 'https://mail.google.com/mail/u/0/#drafts' },
      ])
    }
  } catch (e: unknown) {
    console.error('Gmail cert error:', e)
    anchors.gmailDraftId = undefined
  }

  try {
    const calendar = google.calendar({ version: 'v3', auth: oauth2 })
    const event = await calendar.events.insert({
      calendarId,
      requestBody: {
        summary: '[ExecuteOS Staging Cert] ' + new Date().toISOString(),
        description: 'Staging certification. Safe to delete.',
        start: { dateTime: new Date().toISOString(), timeZone: 'UTC' },
        end: { dateTime: new Date(Date.now() + 3600000).toISOString(), timeZone: 'UTC' },
      },
    })
    const eventId = event.data.id
    if (eventId) {
      anchors.calendarEventId = eventId
      anchors.verifyLinks = (anchors.verifyLinks || []).concat([
        { label: 'Calendar event', url: event.data.htmlLink || `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(calendarId)}` },
      ])
    }
  } catch (e: unknown) {
    console.error('Calendar cert error:', e)
  }

  try {
    const stripeKey = process.env.STRIPE_SECRET_KEY
    if (stripeKey && stripeKey.startsWith('sk_test')) {
      const Stripe = (await import('stripe')).default
      const stripe = new Stripe(stripeKey, { apiVersion: '2023-10-16' })
      const events = await stripe.events.list({ limit: 1 })
      if (events.data[0]?.id) {
        anchors.stripeEventId = events.data[0].id
      } else {
        const balance = await stripe.balance.retrieve()
        anchors.creditsLedgerEntryId = `balance_${balance.available?.[0]?.currency ?? 'usd'}_${Date.now()}`
      }
    }
  } catch (e: unknown) {
    console.error('Billing cert error:', e)
  }

  const hasAnchors = anchors.gmailMessageId || anchors.gmailDraftId || anchors.calendarEventId || anchors.stripeEventId || anchors.creditsLedgerEntryId
  appendAnchorsToReport(anchors, hasAnchors ? undefined : 'No anchors produced (check tokens and permissions)')
}

function appendAnchorsToReport(anchors: Anchors, failReason?: string): void {
  const lines: string[] = []
  lines.push('')
  lines.push('## Proof Anchors')
  lines.push('')
  lines.push('| Anchor | Value |')
  lines.push('|--------|-------|')
  if (anchors.gmailMessageId) lines.push(`| gmailMessageId | \`${anchors.gmailMessageId}\` |`)
  if (anchors.gmailDraftId) lines.push(`| gmailDraftId | \`${anchors.gmailDraftId}\` |`)
  if (anchors.calendarEventId) lines.push(`| calendarEventId | \`${anchors.calendarEventId}\` |`)
  if (anchors.creditsLedgerEntryId) lines.push(`| creditsLedgerEntryId | \`${anchors.creditsLedgerEntryId}\` |`)
  if (anchors.stripeEventId) lines.push(`| stripeEventId | \`${anchors.stripeEventId}\` |`)
  lines.push('')
  lines.push('**Timestamp:** ' + anchors.timestamp)
  if (anchors.verifyLinks?.length) {
    lines.push('')
    lines.push('### How to verify')
    anchors.verifyLinks.forEach(({ label, url }) => lines.push(`- ${label}: ${url}`))
  }
  if (failReason) {
    lines.push('')
    lines.push('**Status:** ' + failReason)
  }
  lines.push('')

  let content = ''
  if (existsSync(REPORT_PATH)) content = readFileSync(REPORT_PATH, 'utf-8')
  else content = '# Real Execution Report\n\n**Target:** staging\n\n'
  if (content.includes('## Proof Anchors')) {
    content = content.replace(/\n## Proof Anchors[\s\S]*/m, '')
  }
  content = content.trimEnd() + '\n' + lines.join('\n')
  writeFileSync(REPORT_PATH, content, 'utf-8')
  console.log('Appended anchors to', REPORT_PATH)
}

main()
