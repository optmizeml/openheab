# Capability Packs Catalog

## Overview

Standardized "Capability Packs" for common high-demand tasks that are often not natively executable. These packs are structured completions, not integrations.

## Packs Implemented

### 1. Sales Script Pack

**File**: `lib/executeos/packs/sales-script-pack.ts`

**Output**:
- Complete sales script (hook, offer, objections, closing, follow-up)
- Checklist to confirm completion
- Optional "execute next step" options (only if explicit EXECUTE)

**Use Cases**:
- "Write me a sales script for TJR course"
- "Create a pitch for my product"
- "Draft objection handling responses"

### 2. Outreach Pack

**File**: `lib/executeos/packs/outreach-pack.ts`

**Output**:
- Outreach sequence plan
- Segmentation strategy
- Personalization rules
- Checklist

**Use Cases**:
- "Plan an outreach sequence"
- "Create a cold email campaign"
- "Design a follow-up sequence"

### 3. Job Pack

**File**: `lib/executeos/packs/job-pack.ts`

**Output**:
- Resume tailoring guide
- Cover letter
- Application checklist

**Use Cases**:
- "Help me apply to jobs"
- "Tailor my resume for this role"
- "Write a cover letter"

### 4. Content Pack

**File**: `lib/executeos/packs/content-pack.ts`

**Output**:
- Hooks
- Scripts per platform
- Content schedule
- Repurposing strategy
- Checklist

**Use Cases**:
- "Create a content plan"
- "Generate social media hooks"
- "Plan a week of content"

### 5. Admin Pack

**File**: `lib/executeos/packs/admin-pack.ts`

**Output**:
- Meeting agenda
- Follow-up email
- Action items
- Checklist

**Use Cases**:
- "Create a meeting agenda"
- "Draft a follow-up email"
- "Organize action items"

### 6. Research Pack

**File**: `lib/executeos/packs/research-pack.ts`

**Output**:
- Sources with summaries
- Research summary (findings, insights, recommendations)
- Action points
- Checklist

**Use Cases**:
- "Research this topic"
- "Find information about X"
- "Summarize research findings"

### 7. Operations Pack

**File**: `lib/executeos/packs/operations-pack.ts`

**Output**:
- SOP (Standard Operating Procedure)
- Checklist with verification
- Delegation plan

**Use Cases**:
- "Create an SOP for X"
- "Build a process checklist"
- "Plan task delegation"

### 8. Personal Pack

**File**: `lib/executeos/packs/personal-pack.ts`

**Output**:
- Routine schedule
- Reminders
- Habit plan
- Checklist

**Use Cases**:
- "Create a morning routine"
- "Set up habit tracking"
- "Plan my daily schedule"

## Pack Structure

Each pack outputs:
1. **Finished artifact** - The main deliverable
2. **Checklist** - To confirm completion
3. **Optional "execute next step"** - Only if explicit EXECUTE intent

## Integration

Packs are called when:
- Task matches pack domain (sales, outreach, job, etc.)
- Capability resolution determines pack is appropriate
- User explicitly requests pack-type output

Packs integrate with:
- Outcome contracts (artifacts become contract artifacts)
- Proof engine (pack outputs become proof items)
- Follow-through (if user-verifiable)

---

**Status**: ✅ 8 Packs Implemented
