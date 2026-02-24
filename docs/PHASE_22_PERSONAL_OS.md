# PHASE 22 — PERSONAL OS UNIFICATION

## Overview

Unified "Today / This Week" chat command that aggregates commitments, calendar, tasks, follow-throughs, email triage, and meeting prep into a single view.

## Features

### Today Summary
- **Commitments**: All commitments due today
- **Calendar Events**: All meetings and events today
- **Tasks**: All tasks due today
- **Follow-Throughs**: Follow-up items due today
- **Meeting Preps**: Preparation packets for today's meetings
- **Priorities**: Top 5 priorities extracted
- **Summary**: AI-generated concise summary

### This Week Summary
- **Weekly Overview**: Commitments, events, tasks for the week
- **Weekly Goals**: Top 7 goals extracted
- **Summary**: AI-generated weekly overview

### Email Triage
- **Categorization**: Automatic email categorization
- **Action Items**: Extract action items from emails
- **Prioritization**: Urgent and action-required emails highlighted
- **Summary**: Concise triage summary

### Meeting Prep
- **Agenda**: Meeting agenda
- **Talking Points**: Key points to discuss
- **Questions**: Questions to ask
- **Context**: Background context

### Follow-Up Drafts
- **Draft Emails**: Pre-written follow-up emails
- **Recipients**: Auto-populated recipient list
- **Linked to Events**: Automatically linked to calendar events

## Files

- `lib/executeos/personal-os/today.ts` - Today/This Week functionality
- `lib/executeos/personal-os/triage.ts` - Email triage
- `supabase/migrations/049_personal_os_unification.sql` - Database schema

## Chat Commands

### "What's on my plate today?"
Returns today's summary with:
- Commitments
- Calendar events
- Tasks
- Follow-throughs
- Meeting preps
- Priorities
- Summary

### "What's on my plate this week?"
Returns weekly summary with:
- Commitments for the week
- Calendar events for the week
- Tasks for the week
- Follow-throughs for the week
- Weekly goals
- Summary

### "Triage my emails"
Returns email triage summary with:
- Total emails
- Unread count
- Urgent count
- Action items
- Categories
- Summary

## Database Schema

### `calendar_events`
- `id`: Event ID
- `user_id`: User who owns event
- `title`: Event title
- `start_time`: Start time
- `end_time`: End time
- `location`: Event location
- `attendees`: JSONB array of attendees
- `description`: Event description
- `meeting_prep_id`: Link to meeting prep
- `follow_up_draft_id`: Link to follow-up draft

### `tasks`
- `id`: Task ID
- `user_id`: User who owns task
- `title`: Task title
- `description`: Task description
- `due_date`: Due date
- `status`: pending, in_progress, completed
- `priority`: low, medium, high
- `source`: Where task came from

### `follow_throughs`
- `id`: Follow-through ID
- `user_id`: User who owns follow-through
- `title`: Follow-through title
- `description`: Description
- `due_date`: Due date
- `status`: pending, completed
- `related_to`: Related item ID

### `meeting_preps`
- `id`: Prep ID
- `user_id`: User who owns prep
- `event_id`: Related calendar event
- `agenda`: Meeting agenda
- `talking_points`: JSONB array of talking points
- `questions`: JSONB array of questions
- `context`: Background context

### `follow_up_drafts`
- `id`: Draft ID
- `user_id`: User who owns draft
- `event_id`: Related calendar event
- `draft`: Draft email content
- `recipients`: JSONB array of recipients

### `emails`
- `id`: Email ID
- `user_id`: User who owns email
- `from_email`: Sender email
- `to_email`: Recipient email
- `subject`: Email subject
- `body`: Email body
- `received_at`: Received timestamp
- `read`: Whether email is read
- `priority`: low, medium, high, urgent
- `category`: Email category
- `action_required`: Whether action is required

## Usage

```typescript
// Get today's summary
const today = await getTodaySummary(userId)
console.log(today.summary)
console.log(today.priorities)

// Get this week's summary
const week = await getThisWeekSummary(userId)
console.log(week.summary)
console.log(week.weeklyGoals)

// Create meeting prep
const prep = await createMeetingPrep(userId, eventId, {
  agenda: 'Discuss project',
  talkingPoints: ['Point 1', 'Point 2'],
  questions: ['Question 1'],
})

// Create follow-up draft
const draft = await createFollowUpDraft(
  userId,
  eventId,
  'Thank you for the meeting...',
  ['attendee1@example.com']
)

// Generate email triage
const triage = await generateEmailTriageSummary(userId)
console.log(triage.summary)
console.log(triage.actionItems)
```

## Dev Verification Checklist

- [ ] Run migration: `049_personal_os_unification.sql`
- [ ] Test today summary
- [ ] Test this week summary
- [ ] Test email triage
- [ ] Test meeting prep creation
- [ ] Test follow-up draft creation
- [ ] Verify commitments tracked
- [ ] Run tests: `npm test tests/personal-os-unification.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/personal-os-unification.test.ts
```
