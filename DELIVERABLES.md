# Deliverables System - Guaranteed Value Mode

## Overview

The Deliverables System ensures that **every goal produces tangible, valuable outputs** even when integrations are missing or execution is simulated. This is "Guaranteed Value Mode" - users always get something they can use immediately.

## Core Principle

**No goal should complete without producing at least one deliverable.**

Even if:
- Integrations aren't connected
- Steps are simulated
- Execution fails partially

The system **always generates**:
- Structured plans
- Drafts and templates
- Lists and resources
- Next actions

## Deliverable Types

### 1. `plan`
Structured execution plan with steps, strategy, and expected outcomes.

**Example:**
```json
{
  "objective": "Get paying clients via email outreach",
  "strategy": "Email outreach campaign",
  "steps": ["Load leads", "Draft emails", "Send emails", "Monitor replies"],
  "expectedOutcomes": ["Emails sent", "Replies received", "Qualified leads"]
}
```

### 2. `draft`
Ready-to-use content drafts (emails, posts, messages).

**Example:**
- Email drafts with subject + body
- Social media post drafts
- Message templates

### 3. `list`
Structured lists (leads, jobs, ideas, etc.).

**Example:**
- Lead list with emails, names, companies
- Job opportunities list
- 30 post ideas

### 4. `template`
Reusable templates for common tasks.

**Example:**
- Email outreach templates
- Cover letter templates
- Resume bullet points

### 5. `script`
Step-by-step scripts or sequences.

**Example:**
- Follow-up email sequence
- Social media posting scripts
- Conversation scripts

### 6. `schedule`
Posting schedules, timelines, calendars.

**Example:**
- Social media posting schedule
- Outreach timeline
- Content calendar

### 7. `next_actions`
Actionable next steps for the user.

**Example:**
```json
{
  "actions": [
    "Review and approve email templates",
    "Connect Gmail to enable sending",
    "Monitor replies daily"
  ]
}
```

## How Deliverables Are Created

### During Planning Phase

Deliverables are generated **immediately after plan generation**, before execution begins. This ensures users see value within seconds.

**Flow:**
1. Plan generated → `plan_generated` event
2. Deliverables generated → `deliverable_created` events
3. Execution begins

### For Fixed Goals

**GET_CLIENTS:**
- ✅ Structured plan
- ✅ Lead list (from input)
- ✅ Email outreach templates
- ✅ Follow-up sequence
- ✅ Next actions

**APPLY_JOBS:**
- ✅ Structured plan
- ✅ Job opportunities list
- ✅ Tailored resume bullets
- ✅ Cover letter template
- ✅ Next actions

**RUN_SOCIAL:**
- ✅ Structured plan
- ✅ 30 post ideas
- ✅ 7 ready-to-post scripts
- ✅ Posting schedule
- ✅ Next actions

### For Custom Goals

**CUSTOM_EXECUTION:**
- ✅ Structured plan (from LLM-generated steps)
- ✅ Initial drafts (for content-related steps)
- ✅ Next actions (from steps requiring user input)

## Database Schema

```sql
CREATE TABLE deliverables (
  id UUID PRIMARY KEY,
  goal_id UUID REFERENCES goals(id),
  type TEXT NOT NULL, -- 'plan', 'draft', 'list', etc.
  title TEXT NOT NULL,
  content_json JSONB, -- Structured content
  content_text TEXT,  -- Plain text content
  status TEXT DEFAULT 'active', -- 'active', 'completed', 'archived'
  created_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ
);
```

## API Endpoints

### GET `/api/goals/[id]/deliverables`
Fetch all deliverables for a goal.

**Response:**
```json
{
  "deliverables": [
    {
      "id": "uuid",
      "type": "plan",
      "title": "Outreach Campaign Plan",
      "content_json": {...},
      "status": "active",
      "created_at": "2024-01-01T00:00:00Z"
    }
  ]
}
```

### PATCH `/api/goals/[id]/deliverables`
Update deliverable status (mark as completed).

**Request:**
```json
{
  "deliverableId": "uuid",
  "status": "completed"
}
```

## UI Component

The `DeliverablesPanel` component displays deliverables on the goal execution page:

**Features:**
- ✅ Shows all deliverables for the goal
- ✅ Copy button (copies formatted content)
- ✅ Download button (downloads as .txt file)
- ✅ Mark Done button (updates status to 'completed')
- ✅ Auto-refreshes every 3 seconds
- ✅ Color-coded by type
- ✅ Icons for each deliverable type

**Location:** `/goals/[id]` page, between Metrics and Timeline

## Events

### `deliverable_created`
Emitted when deliverables are generated.

**Event Data:**
```json
{
  "kind": "deliverable_created",
  "message": "Generated 5 deliverables",
  "data": {
    "count": 5
  }
}
```

## Extending Deliverables

### Adding New Deliverable Types

1. **Update TypeScript type:**
   ```typescript
   export type DeliverableType = 
     | 'plan' | 'draft' | 'list' | 'next_actions'
     | 'script' | 'template' | 'schedule'
     | 'your_new_type'  // Add here
   ```

2. **Add generation logic:**
   - Update `generateGetClientsDeliverables()` or similar
   - Or add to `generateCustomGoalDeliverables()`

3. **Update UI:**
   - Add icon mapping in `getTypeIcon()`
   - Add color mapping in `getTypeColor()`
   - Update `formatDeliverableContent()` if needed

### Adding Deliverables to New Goal Types

1. **Create generator function:**
   ```typescript
   export async function generateYourGoalDeliverables(
     goalId: string,
     input: any,
     intentText: string
   ): Promise<void> {
     // Generate deliverables
   }
   ```

2. **Call in engine:**
   - Add case in `executeGoalPipeline()` after plan generation
   - Emit `deliverable_created` event

3. **Test:**
   - Create goal of new type
   - Verify deliverables appear
   - Test Copy/Download/Mark Done

## Best Practices

### 1. Always Generate Plan
Every goal should have a `plan` deliverable showing the execution strategy.

### 2. Generate Actionable Content
Don't just generate metadata - create content users can actually use:
- ✅ Email templates with full subject + body
- ✅ Post scripts ready to copy-paste
- ✅ Lists in CSV-friendly format

### 3. Format for Copy/Download
Ensure `formatDeliverableContent()` returns human-readable text:
- Lists: One item per line
- Templates: Full text with placeholders
- Scripts: Step-by-step format

### 4. Update Status
Allow users to mark deliverables as "completed" when they've used them.

### 5. Poll for Updates
UI should poll for new deliverables (every 3 seconds) to show them immediately.

## Examples

### GET_CLIENTS Deliverables

**Plan:**
```json
{
  "objective": "Get paying clients via email outreach",
  "strategy": "Email outreach campaign",
  "steps": [...],
  "expectedOutcomes": [...]
}
```

**Email Templates:**
```json
{
  "initial": {
    "subject": "Quick question",
    "body": "Hi,\n\nI noticed your company might benefit from..."
  },
  "followUp": {
    "subject": "Following up",
    "body": "Hi,\n\nJust following up..."
  }
}
```

**Lead List:**
```json
{
  "leads": [
    {"email": "john@example.com", "name": "John Doe", "company": "Acme"},
    {"email": "jane@example.com", "name": "Jane Smith", "company": "XYZ"}
  ],
  "count": 2
}
```

### RUN_SOCIAL Deliverables

**30 Post Ideas:**
```json
{
  "ideas": [
    "5 ways to improve your workflow",
    "The secret to productivity",
    ...
  ]
}
```

**7 Post Scripts:**
```json
{
  "posts": [
    {
      "id": 1,
      "content": "Full post text here...",
      "platform": "all"
    },
    ...
  ]
}
```

## Migration

Run migration `014_deliverables.sql` to:
- Create `deliverables` table
- Add `deliverable_created` event kind
- Set up RLS policies

## Testing

1. **Create a goal** (any type)
2. **Check timeline** for `deliverable_created` event
3. **Verify Deliverables panel** shows deliverables
4. **Test Copy** - should copy formatted content
5. **Test Download** - should download as .txt
6. **Test Mark Done** - should update status

## Future Enhancements

- [ ] Deliverable templates (pre-built for common goals)
- [ ] Deliverable versioning (track changes)
- [ ] Deliverable sharing (export/share links)
- [ ] Deliverable analytics (usage tracking)
- [ ] Rich text formatting for drafts
- [ ] CSV export for lists
- [ ] Calendar integration for schedules
