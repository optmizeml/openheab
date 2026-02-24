# Task Classifier Specification

## Universal Task Classifier

**File**: `lib/executeos/universal-classifier.ts`

**Function**: `classifyUniversalTask(userMessage, userId?, runId?)`

## Classification Dimensions

### 1. Domain

**Types**: writing, sales, marketing, admin, scheduling, research, coding, analysis, operations, personal, unknown

**Mapping**:
- `writing` → Content creation, scripts, copy, editing
- `sales` → Sales scripts, pitches, outreach copy
- `marketing` → Campaigns, social media, content strategy
- `admin` → Calendar, scheduling, organization, coordination
- `scheduling` → Calendar events, meetings, appointments
- `research` → Information gathering, analysis, reports
- `coding` → Programming, scripts, technical tasks
- `analysis` → Data analysis, insights, reports
- `operations` → Business operations, workflows
- `personal` → Personal tasks, reminders, life admin
- `unknown` → Doesn't fit above categories

### 2. Intent Mode

**Types**: THINK, PREPARE, EXECUTE

**Rules**:
- **THINK**: Content creation, explanation, reasoning, editing, scripts, copy, ideas (NO execution)
- **PREPARE**: Planning, structuring, drafting campaigns, generating assets (NO execution)
- **EXECUTE**: Explicit real-world actions (send, apply, book, message, browse, upload, post, schedule)

**Default**: THINK (LAW 1)

### 3. Risk Level

**Types**: none, low, medium, high

**Assessment**:
- `none`: Pure content, no external impact
- `low`: Read-only actions, safe automation
- `medium`: Reversible actions, standard operations
- `high`: Irreversible actions, reputation risk, large scale

### 4. Required Inputs

**Types**: none, missing, complete

**Detection**:
- `none`: No additional inputs needed
- `missing`: Critical inputs are missing (recipients, dates, targets, etc.)
- `complete`: All required inputs are present

### 5. Execution Eligibility

**Types**: allowed, blocked, needs_approval, needs_clarification

**Rules**:
- `allowed`: EXECUTE mode, all inputs present, low/medium risk
- `blocked`: THINK/PREPARE mode, or high risk without approval
- `needs_approval`: EXECUTE mode but high risk or irreversible action
- `needs_clarification`: Ambiguous intent, missing inputs, or unclear scope

## Behavioral Law Enforcement

### LAW 1 — DEFAULT TO THINK

**Enforcement**:
- Default to THINK if confidence < 0.9 for EXECUTE
- Default to THINK on classification error
- Default to THINK on ambiguity

### LAW 2 — PREPARE IS STILL NON-ACTIVE

**Enforcement**:
- PREPARE mode always has `executionEligibility: 'blocked'`
- PREPARE plans filtered to remove execution capabilities

### LAW 3 — EXECUTE REQUIRES EXPLICIT CONSENT

**Enforcement**:
- EXECUTE requires confidence >= 0.95
- EXECUTE requires explicit action verbs
- EXECUTE requires all inputs present
- If ambiguous → `needs_clarification`

### LAW 4 — NO ASSUMPTIONS

**Enforcement**:
- Clarification required if confidence < 0.85
- Clarification required if missing critical inputs
- Clarification required if ambiguous phrases detected

### LAW 5 — SAFETY > COMPLETION

**Enforcement**:
- High risk → `needs_approval` (if EXECUTE) or `blocked` (if THINK/PREPARE)
- Irreversible actions → `needs_approval`
- Ambiguous requests → `needs_clarification`
- Failures → Default to THINK

## Integration

**Router Integration**: `lib/executeos/router.ts`

- Universal classifier runs first
- Falls back to original router if classifier fails
- Results cached for performance
- Classification stored in performance traces

**Backward Compatibility**:
- Universal domains mapped to router domains
- Execution eligibility mapped to actionability
- All existing code continues to work

## Auditing

**Storage**:
- Classification stored in performance traces
- Available in debug bundles
- Queryable for analysis

**Metrics**:
- Classification accuracy
- Mode selection correctness
- Clarification rate
- Failure fallback rate

---

**Status**: ✅ Implemented
