# Phase 2 Audit: Real Execution Primitives

## Current State Analysis

### ✅ What EXISTS

#### A) EMAIL EXECUTION (Gmail)
- ✅ OAuth scopes + token storage + refresh (`lib/google/oauth.ts`)
- ✅ Send emails (`lib/executeos/capabilities.ts`, `lib/executeos/pipelines/get-clients.ts`)
- ✅ Reply polling (`app/api/cron/poll-replies/route.ts`)
- ✅ Rate limiting (50/day, 10/run)
- ✅ Randomized delays (30s - 2min)
- ✅ Calendly link send (in reply polling)
- ⚠️ Follow-up sequencing (basic, needs enhancement)
- ❌ Spam word check
- ❌ Warm-up pacing
- ❌ Bounce handling

#### B) LEAD SOURCING
- ✅ Lead model (`supabase/migrations/016_leads.sql`)
- ✅ CSV upload + paste list (`lib/executeos/leads.ts`)
- ✅ Public business website discovery (simulated in `lib/executeos/lead-sourcing.ts`)
- ✅ Plan gating (FREE/PRO/ELITE caps)

#### C) BROWSER OPERATOR
- ⚠️ Playwright runner (partial in `lib/executeos/browser-execution.ts`)
- ❌ Form fill + submit implementation
- ❌ Screenshot recording
- ❌ Action logging as events
- ❌ Pause/resume support

## Phase 2 Requirements vs Current State

| Requirement | Status | Notes |
|------------|--------|-------|
| Gmail OAuth + refresh | ✅ Complete | Token refresh working |
| Email sending | ✅ Complete | Rate limiting + delays implemented |
| Reply polling | ✅ Complete | Cron job polls every 60-120s |
| Follow-up sequencing | ⚠️ Partial | Basic, needs enhancement |
| Calendly link send | ✅ Complete | Implemented in reply polling |
| Spam word check | ❌ Missing | Need to add |
| Warm-up pacing | ❌ Missing | Need to add |
| Bounce handling | ❌ Missing | Need to add |
| Lead sourcing | ✅ Complete | CSV/paste/auto all working |
| Browser operator | ⚠️ Partial | Needs Playwright implementation |
| Screenshots + logging | ❌ Missing | Need to add |

## Implementation Plan

### 1. Email Deliverability Safeguards
- Create `lib/executeos/email-safeguards.ts`:
  - `checkSpamWords()` - Check subject/body for spam triggers
  - `getWarmupPacing()` - Calculate send volume based on account age
  - `handleBounce()` - Process bounce responses and update lead status

### 2. Enhanced Follow-up Sequencing
- Add follow-up logic to reply polling:
  - Track follow-up count per lead
  - Schedule follow-ups (3 days, 7 days, 14 days)
  - Personalize follow-up messages

### 3. Complete Browser Operator
- Enhance `lib/executeos/browser-execution.ts`:
  - Implement Playwright runner
  - Add form fill + submit
  - Add screenshot capture
  - Add event logging
  - Add pause/resume support
