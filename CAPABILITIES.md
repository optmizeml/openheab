# ExecuteOS Capabilities Registry

## Overview

This document lists all execution capabilities available in ExecuteOS, their requirements, risk levels, and integration dependencies.

---

## Capability Contract

Every capability must define:

- **id**: Unique identifier (e.g., `email.send`)
- **description**: User-facing verb (e.g., "Send email")
- **inputSchema**: Zod schema for input validation
- **outputSchema**: Zod schema for output validation
- **riskLevel**: `low` | `medium` | `high`
- **requires**: Integration requirements (provider, OAuth scopes)
- **execute()**: Real execution function
- **preview()**: Generate preview for approvals
- **canExecute()**: Check if capability can run (integration health, caps, etc.)
- **idempotencyKey()**: Build key for deduplication
- **audit()**: Generate audit ledger entry

---

## Email Capabilities

### `email.send`

**Description**: Send email via Gmail

**Input Schema**:
```typescript
{
  to: string (email)
  subject: string
  body: string
  cc?: string[] (emails)
  bcc?: string[] (emails)
}
```

**Output Schema**:
```typescript
{
  messageId: string
  threadId?: string
  sent: boolean
  to: string
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `gmail`
- Scopes: `https://www.googleapis.com/auth/gmail.send`

**Idempotency**: Prevents sending same email to same recipient within 24 hours

**Caps**: Enforced via `canExecuteEmail()` - checks daily email cap

---

### `email.draft`

**Description**: Draft email content using AI

**Input Schema**:
```typescript
{
  recipient: string
  purpose: string
  context?: Record<string, any>
}
```

**Output Schema**:
```typescript
{
  subject: string
  body: string
}
```

**Risk Level**: `low`

**Requires**: None (uses OpenAI)

**Idempotency**: Based on recipient + purpose

---

## Content Capabilities

### `content.generate`

**Description**: Generate text content using AI

**Input Schema**:
```typescript
{
  prompt: string
  type?: string
}
```

**Output Schema**:
```typescript
{
  content: string
}
```

**Risk Level**: `low`

**Requires**: None (uses OpenAI)

---

## Data Capabilities

### `data.parse`

**Description**: Parse structured data (CSV, text, JSON)

**Input Schema**:
```typescript
{
  data: string
  format: 'csv' | 'text' | 'json'
}
```

**Output Schema**:
```typescript
{
  parsed: Array<Record<string, any>>
}
```

**Risk Level**: `low`

**Requires**: None (pure function)

---

## Web Operator Capabilities (Phase 2)

### `web.navigate`

**Description**: Navigate to a URL

**Input Schema**:
```typescript
{
  url: string
}
```

**Output Schema**:
```typescript
{
  url: string
  title?: string
  loaded: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `browser`
- Scopes: None (uses Playwright)

**Features**:
- Per-user encrypted storage state (cookies, localStorage)
- Screenshot + DOM snapshot at each step
- Captcha/2FA detection with clear escalation
- Safe retries on navigation failures

---

### `web.click`

**Description**: Click an element on a webpage

**Input Schema**:
```typescript
{
  url: string
  selector: string
  waitFor?: string
}
```

**Output Schema**:
```typescript
{
  clicked: boolean
  url: string
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `browser`
- Scopes: None

**Features**:
- Robust selector strategy (role/text/css fallback)
- Safe retries on click failures
- Captcha/2FA detection

---

### `web.type`

**Description**: Type text into an input field

**Input Schema**:
```typescript
{
  url: string
  selector: string
  text: string
  clearFirst?: boolean
}
```

**Output Schema**:
```typescript
{
  typed: boolean
  url: string
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `browser`
- Scopes: None

**Features**:
- Robust selector strategy
- Safe retries on type failures

---

### `web.extract`

**Description**: Extract text or data from a webpage

**Input Schema**:
```typescript
{
  url: string
  selector?: string
  extractType: 'text' | 'table' | 'links'
}
```

**Output Schema**:
```typescript
{
  extracted: any
  type: string
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `browser`
- Scopes: None

**Features**:
- Extracts text, tables, or links
- Supports selector-based or full-page extraction

---

### `web.submit_form`

**Description**: Submit a form on a webpage

**Input Schema**:
```typescript
{
  url: string
  formSelector?: string
  fields: Record<string, string>
}
```

**Output Schema**:
```typescript
{
  submitted: boolean
  redirectUrl?: string
}
```

**Risk Level**: `high` (requires approval)

**Requires**:
- Provider: `browser`
- Scopes: None

**Features**:
- Submit guard prevents double submits
- Captcha/2FA detection
- Screenshot + DOM snapshot before/after

---

### `web.download_file`

**Description**: Download a file from a URL

**Input Schema**:
```typescript
{
  url: string
  filename?: string
}
```

**Output Schema**:
```typescript
{
  downloaded: boolean
  filepath?: string
  size?: number
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `browser`
- Scopes: None

**Features**:
- Automatic file download handling
- File size reporting

---

### `web.upload_file`

**Description**: Upload a file to a form

**Input Schema**:
```typescript
{
  url: string
  fileSelector: string
  filepath: string
}
```

**Output Schema**:
```typescript
{
  uploaded: boolean
  url: string
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `browser`
- Scopes: None

---

## Calendar Capabilities (Phase 1)

### `calendar.create_event`

**Description**: Create a calendar event

**Input Schema**:
```typescript
{
  title: string
  startTime: string (ISO datetime)
  endTime: string (ISO datetime)
  description?: string
  location?: string
  attendees?: string[] (emails)
}
```

**Output Schema**:
```typescript
{
  eventId: string
  calendarId: string
  htmlLink?: string
  created: boolean
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `google_calendar`
- Scopes: `https://www.googleapis.com/auth/calendar.events`

---

### `calendar.update_event`

**Description**: Update an existing calendar event

**Input Schema**:
```typescript
{
  eventId: string
  title?: string
  startTime?: string
  endTime?: string
  description?: string
  location?: string
  attendees?: string[]
}
```

**Output Schema**:
```typescript
{
  eventId: string
  updated: boolean
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `google_calendar`
- Scopes: `https://www.googleapis.com/auth/calendar.events`

---

### `calendar.cancel_event`

**Description**: Cancel/delete a calendar event

**Input Schema**:
```typescript
{
  eventId: string
}
```

**Output Schema**:
```typescript
{
  eventId: string
  cancelled: boolean
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `google_calendar`
- Scopes: `https://www.googleapis.com/auth/calendar.events`

---

### `calendar.find_availability`

**Description**: Find available time slots

**Input Schema**:
```typescript
{
  attendees: string[] (emails)
  durationMinutes: number
  timeMin: string (ISO datetime)
  timeMax: string (ISO datetime)
}
```

**Output Schema**:
```typescript
{
  availableSlots: Array<{
    start: string
    end: string
  }>
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_calendar`
- Scopes: `https://www.googleapis.com/auth/calendar.readonly`

---

### `calendar.invite_attendees`

**Description**: Add attendees to an event

**Input Schema**:
```typescript
{
  eventId: string
  attendees: string[] (emails)
}
```

**Output Schema**:
```typescript
{
  eventId: string
  invited: number
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_calendar`
- Scopes: `https://www.googleapis.com/auth/calendar.events`

---

## Drive/Docs Capabilities (Phase 1)

### `drive.create_doc_from_template`

**Description**: Create a Google Doc from a template

**Input Schema**:
```typescript
{
  templateId?: string
  title: string
  content?: string
}
```

**Output Schema**:
```typescript
{
  docId: string
  docUrl: string
  created: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_drive`
- Scopes: `https://www.googleapis.com/auth/drive.file`

---

### `drive.update_doc`

**Description**: Update a Google Doc (append or replace sections)

**Input Schema**:
```typescript
{
  docId: string
  action: 'append' | 'replace'
  content: string
  section?: string
}
```

**Output Schema**:
```typescript
{
  docId: string
  updated: boolean
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `google_drive`
- Scopes: `https://www.googleapis.com/auth/drive.file`

---

### `drive.upload_file`

**Description**: Upload a file to Google Drive

**Input Schema**:
```typescript
{
  filepath: string
  filename: string
  folderId?: string
  mimeType?: string
}
```

**Output Schema**:
```typescript
{
  fileId: string
  fileUrl: string
  uploaded: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_drive`
- Scopes: `https://www.googleapis.com/auth/drive.file`

---

### `drive.share_file_permissions`

**Description**: Share a file with specific permissions

**Input Schema**:
```typescript
{
  fileId: string
  email: string
  role: 'reader' | 'writer' | 'commenter'
}
```

**Output Schema**:
```typescript
{
  fileId: string
  shared: boolean
  permissionId?: string
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `google_drive`
- Scopes: `https://www.googleapis.com/auth/drive.file`

---

### `drive.create_folder`

**Description**: Create a folder in Google Drive

**Input Schema**:
```typescript
{
  name: string
  parentFolderId?: string
}
```

**Output Schema**:
```typescript
{
  folderId: string
  folderUrl: string
  created: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_drive`
- Scopes: `https://www.googleapis.com/auth/drive.file`

---

## Sheets Capabilities (Phase 1)

### `sheets.create_sheet`

**Description**: Create a new Google Sheet

**Input Schema**:
```typescript
{
  title: string
  headers?: string[]
}
```

**Output Schema**:
```typescript
{
  sheetId: string
  sheetUrl: string
  created: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_sheets`
- Scopes: `https://www.googleapis.com/auth/spreadsheets`

---

### `sheets.append_rows`

**Description**: Append rows to a sheet

**Input Schema**:
```typescript
{
  sheetId: string
  range?: string
  rows: Array<Array<string | number>>
}
```

**Output Schema**:
```typescript
{
  sheetId: string
  appended: number
  updatedRange?: string
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_sheets`
- Scopes: `https://www.googleapis.com/auth/spreadsheets`

---

### `sheets.update_cells`

**Description**: Update specific cells in a sheet

**Input Schema**:
```typescript
{
  sheetId: string
  range: string (e.g., "A1:B2")
  values: Array<Array<string | number>>
}
```

**Output Schema**:
```typescript
{
  sheetId: string
  updated: number
  updatedRange?: string
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_sheets`
- Scopes: `https://www.googleapis.com/auth/spreadsheets`

---

### `sheets.export_csv`

**Description**: Export a sheet as CSV

**Input Schema**:
```typescript
{
  sheetId: string
  range?: string
}
```

**Output Schema**:
```typescript
{
  sheetId: string
  csvData: string
  exported: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `google_sheets`
- Scopes: `https://www.googleapis.com/auth/spreadsheets.readonly`

---

## Gmail Improvements (Phase 1)

### `email.reply_in_thread`

**Description**: Reply to an email thread

**Input Schema**:
```typescript
{
  threadId: string
  body: string
  replyAll?: boolean
}
```

**Output Schema**:
```typescript
{
  messageId: string
  threadId: string
  replied: boolean
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `gmail`
- Scopes: `https://www.googleapis.com/auth/gmail.send`

---

### `email.label_thread`

**Description**: Add/remove labels from a thread

**Input Schema**:
```typescript
{
  threadId: string
  labelIds: string[]
  action: 'add' | 'remove'
}
```

**Output Schema**:
```typescript
{
  threadId: string
  labeled: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `gmail`
- Scopes: `https://www.googleapis.com/auth/gmail.modify`

---

### `email.archive_thread`

**Description**: Archive a thread

**Input Schema**:
```typescript
{
  threadId: string
}
```

**Output Schema**:
```typescript
{
  threadId: string
  archived: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `gmail`
- Scopes: `https://www.googleapis.com/auth/gmail.modify`

---

### `email.mark_read_unread`

**Description**: Mark thread as read or unread

**Input Schema**:
```typescript
{
  threadId: string
  read: boolean
}
```

**Output Schema**:
```typescript
{
  threadId: string
  marked: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `gmail`
- Scopes: `https://www.googleapis.com/auth/gmail.modify`

---

### `email.search_threads`

**Description**: Search for email threads

**Input Schema**:
```typescript
{
  query: string (Gmail search syntax)
  maxResults?: number
}
```

**Output Schema**:
```typescript
{
  threads: Array<{
    threadId: string
    subject?: string
    snippet?: string
  }>
  found: number
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `gmail`
- Scopes: `https://www.googleapis.com/auth/gmail.readonly`

---

## File Capabilities (Phase 3)

### `file.upload`

**Description**: Upload a file to storage

**Input Schema**:
```typescript
{
  filepath: string
  filename: string
  folder?: string
}
```

**Output Schema**:
```typescript
{
  fileId: string
  fileUrl: string
  uploaded: boolean
}
```

**Risk Level**: `low`

**Requires**: Supabase Storage or equivalent

---

### `file.parse_pdf_text`

**Description**: Extract text from PDF

**Input Schema**:
```typescript
{
  fileId: string
}
```

**Output Schema**:
```typescript
{
  fileId: string
  text: string
  pageCount?: number
}
```

**Risk Level**: `low`

**Requires**: PDF parsing library

---

### `file.parse_csv`

**Description**: Parse CSV file

**Input Schema**:
```typescript
{
  fileId: string
  hasHeaders?: boolean
}
```

**Output Schema**:
```typescript
{
  fileId: string
  rows: Array<Record<string, any>>
  headers?: string[]
}
```

**Risk Level**: `low`

**Requires**: CSV parsing library

---

### `file.extract_entities`

**Description**: Extract entities (tasks, dates, invoices, contacts) from file

**Input Schema**:
```typescript
{
  fileId: string
  entityTypes: Array<'tasks' | 'dates' | 'invoices' | 'contacts'>
}
```

**Output Schema**:
```typescript
{
  fileId: string
  entities: {
    tasks?: Array<{ text: string; dueDate?: string }>
    dates?: Array<{ text: string; date: string }>
    invoices?: Array<{ amount: number; dueDate: string }>
    contacts?: Array<{ name: string; email?: string; phone?: string }>
  }
}
```

**Risk Level**: `low`

**Requires**: OpenAI for entity extraction

---

## Communications Capabilities (Phase 4)

### `sms.send`

**Description**: Send SMS via Twilio

**Input Schema**:
```typescript
{
  to: string (phone number)
  message: string
}
```

**Output Schema**:
```typescript
{
  messageId: string
  sent: boolean
  to: string
}
```

**Risk Level**: `medium`

**Requires**:
- Provider: `twilio`
- API Key + Secret

---

### `slack.send_message`

**Description**: Send Slack message

**Input Schema**:
```typescript
{
  channel: string
  text: string
  threadTs?: string
}
```

**Output Schema**:
```typescript
{
  messageId: string
  sent: boolean
  channel: string
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `slack`
- Bot Token

---

### `slack.reply_thread`

**Description**: Reply to Slack thread

**Input Schema**:
```typescript
{
  channel: string
  threadTs: string
  text: string
}
```

**Output Schema**:
```typescript
{
  messageId: string
  replied: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `slack`
- Bot Token

---

### `discord.send_message`

**Description**: Send Discord message

**Input Schema**:
```typescript
{
  channelId: string
  content: string
}
```

**Output Schema**:
```typescript
{
  messageId: string
  sent: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `discord`
- Bot Token

---

## Task Capabilities (Phase 5)

### `task.create`

**Description**: Create an internal task

**Input Schema**:
```typescript
{
  title: string
  description?: string
  dueDate?: string (ISO datetime)
  priority?: 'low' | 'medium' | 'high'
}
```

**Output Schema**:
```typescript
{
  taskId: string
  created: boolean
}
```

**Risk Level**: `low`

**Requires**: None (internal)

---

### `task.complete`

**Description**: Mark task as complete

**Input Schema**:
```typescript
{
  taskId: string
}
```

**Output Schema**:
```typescript
{
  taskId: string
  completed: boolean
}
```

**Risk Level**: `low`

**Requires**: None

---

### `task.snooze`

**Description**: Snooze a task

**Input Schema**:
```typescript
{
  taskId: string
  until: string (ISO datetime)
}
```

**Output Schema**:
```typescript
{
  taskId: string
  snoozed: boolean
}
```

**Risk Level**: `low`

**Requires**: None

---

### `task.list_open`

**Description**: List open tasks

**Input Schema**:
```typescript
{
  limit?: number
  priority?: 'low' | 'medium' | 'high'
}
```

**Output Schema**:
```typescript
{
  tasks: Array<{
    taskId: string
    title: string
    dueDate?: string
    priority?: string
  }>
  count: number
}
```

**Risk Level**: `low`

**Requires**: None

---

## Connector Capabilities (Phase 6)

### `notion.create_page`

**Description**: Create a Notion page

**Input Schema**:
```typescript
{
  parentId: string
  title: string
  content?: Array<{ type: string; content: any }>
}
```

**Output Schema**:
```typescript
{
  pageId: string
  pageUrl: string
  created: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `notion`
- Integration Token

---

### `notion.update_page`

**Description**: Update a Notion page

**Input Schema**:
```typescript
{
  pageId: string
  title?: string
  content?: Array<{ type: string; content: any }>
}
```

**Output Schema**:
```typescript
{
  pageId: string
  updated: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `notion`
- Integration Token

---

### `notion.append_block`

**Description**: Append a block to a Notion page

**Input Schema**:
```typescript
{
  pageId: string
  block: { type: string; content: any }
}
```

**Output Schema**:
```typescript
{
  pageId: string
  blockId: string
  appended: boolean
}
```

**Risk Level**: `low`

**Requires**:
- Provider: `notion`
- Integration Token

---

### `webhook.send`

**Description**: Send a webhook (escape hatch)

**Input Schema**:
```typescript
{
  url: string
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  headers?: Record<string, string>
  body?: any
}
```

**Output Schema**:
```typescript
{
  statusCode: number
  response?: any
  sent: boolean
}
```

**Risk Level**: `high` (requires approval)

**Requires**: None (but user must provide URL)

---

## Integration Health Checks

Each capability that requires an integration must implement health checks:

1. **OAuth Token Validity**: Check if refresh token exists and is valid
2. **Scope Verification**: Ensure required scopes are granted
3. **API Connectivity**: Test a simple API call
4. **Rate Limit Status**: Check if near rate limits

Health checks are performed in `canExecute()` before execution.

---

## Capability Execution Flow

1. **Input Validation**: Validate input against Zod schema
2. **canExecute() Check**: Verify integration health, caps, permissions
3. **Risk Gating**: High-risk capabilities require approval
4. **Idempotency Check**: Prevent duplicate execution within dedupe window
5. **Execute**: Run capability with retry logic (low-risk only)
6. **Output Validation**: Validate output against Zod schema
7. **Audit Log**: Write to execution ledger
8. **Event Emission**: Emit event for chat conversion

---

## CapabilityRunner

The `CapabilityRunner` class enforces all contracts:

- Validates inputs/outputs
- Checks `canExecute()`
- Enforces risk gating (high-risk → approval)
- Checks idempotency (prevents duplicates)
- Retries with backoff (low-risk only)
- Logs to audit ledger
- Emits events for chat

---

## Future Capabilities

Planned but not yet implemented:

- CRM capabilities (HubSpot, Pipedrive)
- Project management (Trello, Asana, Jira)
- Social media (Instagram, Twitter, LinkedIn)
- Video conferencing (Zoom, Google Meet)
- Payment processing (Stripe)
- Database operations (Supabase direct)

---

## Notes

- All capabilities are registered in `lib/executeos/capability-registry.ts`
- Capabilities are organized by domain in `lib/executeos/capabilities/`
- The registry is imported in `lib/executeos/capabilities/index.ts`
- CapabilityRunner is used by the execution engine to run capabilities
