# GET_CLIENTS Gmail Implementation Complete

## Overview
Fully working Gmail-based client acquisition pipeline for ExecuteOS. Implements lead ingestion, email drafting, Gmail sending with rate limiting, reply polling, and automatic qualification with calendly link sending.

## Implementation Summary

### 1. Database Schema
**File**: `supabase/migrations/011_get_clients_gmail.sql`
- Created `sent_emails` table to track:
  - Sent emails with Gmail message/thread IDs
  - Reply status and body
  - Qualification status
  - Calendly link sending status
- RLS policies for user data isolation

### 2. GET_CLIENTS Pipeline
**File**: `lib/executeos/pipelines/get-clients.ts`

**Features**:
- **Lead Ingestion**: Parses leads from text/CSV format (`email,name,company`)
- **Email Drafting**: Personalized emails with subject and body based on lead data
- **Gmail Sending**: 
  - Rate limiting: 50 emails/day, 10 per run
  - Randomized delays: 30s - 2min between emails
  - Gmail API integration with retry logic
  - Tracks sent emails in `sent_emails` table
- **Event Emission**: All steps emit `ExecutionEvents` for live feed
- **Metrics**: Updates `OutcomeMetrics` for tracking

**Input Format**:
```typescript
{
  offer: string
  idealCustomer: string
  calendlyLink?: string
  leadsText?: string // CSV or line-separated emails
  channel?: 'email' | 'instagram' | 'linkedin' | 'all'
}
```

### 3. Reply Polling Cron Job
**File**: `app/api/cron/poll-replies/route.ts`

**Features**:
- Polls Gmail threads every 60-120 seconds for active GET_CLIENTS goals
- Checks for replies to sent emails
- Extracts reply body and sender
- **Qualification Logic**: Simple keyword-based (can be enhanced with LLM)
  - Positive: "interested", "yes", "schedule", etc.
  - Negative: "not interested", "unsubscribe", etc.
- **Automatic Calendly Link**: Sends calendly link to qualified leads
- Emits events and updates metrics

**Setup**:
- Requires `CRON_SECRET` environment variable
- Call via: `POST /api/cron/poll-replies` with `Authorization: Bearer {CRON_SECRET}`
- Recommended: Set up Vercel Cron or similar to call every 60-120 seconds

### 4. Updated Start Form
**File**: `components/executeos/get-clients-start.tsx`

**Changes**:
- New input fields: `offer`, `idealCustomer`, `leadsText`, `calendlyLink`
- Removed legacy fields: `niche`, `targetCustomer`
- Supports pasting leads as CSV or line-separated emails

### 5. Events Emitted

All events are stored in `execution_events` table:

- `lead_loaded` - When leads are parsed from input
- `email_draft_created` - For each drafted email
- `email_sent` - When email successfully sent via Gmail
- `send_failed` - When email send fails
- `reply_received` - When reply detected in Gmail thread
- `qualified_lead` - When lead qualifies based on reply
- `call_link_sent` - When calendly link sent to qualified lead
- `daily_cap_reached` - When daily email limit reached
- `rate_limited` - When rate limiting kicks in

### 6. Metrics Updated

All metrics stored in `outcome_metrics` table:

- `leads_loaded` - Total leads loaded
- `emails_sent` - Total emails sent
- `replies_received` - Total replies received
- `qualified_leads` - Total qualified leads
- `call_links_sent` - Total calendly links sent
- `daily_cap_reached` - Count of times daily cap hit

## Environment Variables

**File**: `.env.example` (created)

Required for Gmail integration:
```
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback
CRON_SECRET=your-random-secret-string
```

## Usage

1. **Connect Gmail**: User must connect Google account via OAuth (existing flow)
2. **Start Goal**: Fill out form at `/goal/get-clients/start`
   - Enter offer, ideal customer, leads (CSV or line-separated), optional calendly link
3. **Monitor**: View live feed at `/goals/[id]`
   - See emails sent, replies received, qualifications
4. **Automatic**: Reply polling runs via cron job
   - Checks for replies every 60-120 seconds
   - Qualifies leads and sends calendly links automatically

## Rate Limits

- **Daily Cap**: 50 emails per user per day
- **Per Run**: 10 emails per execution run
- **Delays**: 30 seconds - 2 minutes randomized delay between emails
- **Reply Polling**: Every 60-120 seconds (configurable via cron)

## Future Enhancements

1. **LLM Qualification**: Replace keyword-based qualification with LLM analysis
2. **Multi-threaded Replies**: Handle complex reply threads better
3. **A/B Testing**: Test different email templates
4. **Analytics**: Track open rates, click rates (requires Gmail API enhancements)
5. **Scheduling**: Allow scheduling emails for specific times
6. **Templates**: User-defined email templates

## Files Changed

- `supabase/migrations/011_get_clients_gmail.sql` (new) - Database schema for sent_emails tracking
- `lib/executeos/pipelines/get-clients.ts` (updated) - Full Gmail pipeline implementation
- `app/api/cron/poll-replies/route.ts` (new) - Reply polling cron job
- `components/executeos/get-clients-start.tsx` (updated) - Updated form with new fields
- `.env.example` (created) - Environment variable template
- `CRON_SETUP.md` (new) - Setup guide for reply polling cron job

## Testing

1. Run migration: `supabase migration up`
2. Set up cron job to call `/api/cron/poll-replies` every 60-120 seconds
3. Connect Gmail account
4. Start a GET_CLIENTS goal with test leads
5. Monitor events and metrics in real-time

## Build Status

✅ Build passes (OAuth callback warnings are expected for static generation)
✅ No TypeScript errors
✅ All linter checks pass
