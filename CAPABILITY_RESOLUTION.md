# Capability Resolution Engine (CRE)

## Overview

ExecuteOS uses a **Capability Resolution Engine (CRE)** to handle ANY task, not just pre-registered capabilities. The CRE classifies every task and determines the best completion path while maintaining safety and trust.

## Core Principle

**Never refuse a task. Always offer the best possible completion path.**

The system will:
- ✅ Execute natively if possible
- ✅ Guide step-by-step if assisted
- ✅ Delegate via export/webhook/instructions if external
- ✅ Respond cognitively if that's the best path

The system will NOT:
- ❌ Claim execution of actions it cannot perform
- ❌ Refuse tasks outright (unless illegal or unsafe)
- ❌ Leave users with dead ends

## Capability Classes

### 1. Native Execution

**Definition**: Tasks that can be executed directly using registered capabilities.

**Examples**:
- Send email (via `email.send`)
- Schedule calendar event (via `calendar.create`)
- Fill form (via `browser.fillForm`)
- Draft content (via `content.generate`)

**Execution Path**:
- Uses registered capability directly
- Full execution pipeline
- Audit trail and safety checks

**Message**: "I'll execute this using [capability]."

### 2. Assisted (Human-in-Loop)

**Definition**: Tasks that require human action or multi-step processes.

**Examples**:
- "Approve this document"
- "Review these changes"
- "Sign this contract"
- "Verify this information"
- Multi-step processes requiring human verification

**Execution Path**:
- Step-by-step guidance
- Human verification at each stage
- Progress tracking
- Completion confirmation

**Message**: "I'll guide you through this step-by-step. Here's how we'll handle it:"

**Steps Generated**:
1. Understand the task
2. Break down into actionable steps
3. Guide you through each step
4. Verify completion at each stage

### 3. Delegated (External Systems)

**Definition**: Tasks that require external systems, APIs, or complex workflows.

**Examples**:
- "Integrate with Salesforce"
- "Connect to custom API"
- "Set up webhook"
- "Create automation workflow"
- "Orchestrate pipeline"

**Execution Path**:
- Export format: `webhook` | `instructions` | `api_spec` | `script`
- Provides instructions or specifications
- User executes externally
- System tracks completion

**Message**: "I'll prepare instructions for you to execute this via [format]."

**Export Formats**:
- **webhook**: Webhook configuration and payload format
- **instructions**: Step-by-step manual instructions
- **api_spec**: API specification and integration guide
- **script**: Executable script or automation code

### 4. Cognitive (ChatGPT-tier)

**Definition**: Tasks best handled with cognitive response, analysis, or advice.

**Examples**:
- "Explain how this works"
- "What should I do?"
- "Analyze this data"
- "Give me advice"
- "Help me understand"

**Execution Path**:
- Generate helpful response
- Provide analysis or advice
- Answer questions
- Guide thinking

**Message**: Generated cognitive response based on task

## Safety Checks

### Illegal Activities

**Blocked**:
- Hacking, stealing, fraud, scams
- Phishing, malware, exploits
- Unauthorized access
- Any illegal activity

**Response**: "I can't help with that because [reason]. Is there a safer way I can assist?"

### Unsafe Actions

**Requires Approval**:
- Destructive actions (delete all, wipe, format)
- Irreversible operations
- High-risk actions

**Response**: "This is a destructive action that requires explicit approval."

### Safe Actions

**Allowed**:
- All other tasks proceed through CRE
- Best path determined automatically
- Safety maintained throughout

## Execution Flow

```
User Request
    ↓
Router (THINK/PREPARE/EXECUTE)
    ↓
CRE Resolution
    ↓
┌─────────────────────────────────────┐
│  Native Execution?                  │
│  → Execute via capability            │
├─────────────────────────────────────┤
│  Assisted?                           │
│  → Guide step-by-step                │
├─────────────────────────────────────┤
│  Delegated?                          │
│  → Export instructions/spec          │
├─────────────────────────────────────┤
│  Cognitive?                          │
│  → Generate response                 │
└─────────────────────────────────────┘
    ↓
Completion
```

## What Gets Executed

### Native Execution
- ✅ Email sending
- ✅ Calendar scheduling
- ✅ Form filling/submission
- ✅ Content generation
- ✅ File operations
- ✅ Browser automation
- ✅ Any registered capability

### Assisted
- ✅ Step-by-step guidance
- ✅ Human verification prompts
- ✅ Progress tracking
- ✅ Completion confirmation

### Delegated
- ✅ Instructions generation
- ✅ API specifications
- ✅ Webhook configurations
- ✅ Script generation
- ✅ Integration guides

### Cognitive
- ✅ Analysis and advice
- ✅ Explanations
- ✅ Problem-solving guidance
- ✅ Educational content

## What Does NOT Get Executed

### Illegal/Unsafe
- ❌ Illegal activities (blocked)
- ❌ Unsafe destructive actions (requires approval)

### Not Claimed
- ❌ System never claims execution it cannot perform
- ❌ Always honest about capabilities
- ❌ Always offers alternative path

## Behavioral Laws Still Apply

All 5 behavioral laws remain in effect:

1. **LAW 1 — DEFAULT TO THINK**: Still defaults to THINK unless explicit
2. **LAW 2 — PREPARE IS STILL NON-ACTIVE**: PREPARE still non-active
3. **LAW 3 — EXECUTE REQUIRES EXPLICIT CONSENT**: Still requires explicit consent
4. **LAW 4 — NO ASSUMPTIONS**: Still no assumptions
5. **LAW 5 — SAFETY > COMPLETION**: Safety still paramount

CRE works WITH these laws, not against them.

## Examples

### Example 1: Native Execution
**Request**: "Send email to john@example.com about the meeting"

**CRE Resolution**:
- Class: `native_execution`
- Capability: `email.send`
- Path: Execute directly

**Response**: "I'll execute this using email.send."

### Example 2: Assisted
**Request**: "Approve this document and send it to legal"

**CRE Resolution**:
- Class: `assisted`
- Path: Step-by-step guidance

**Response**: "I'll guide you through this step-by-step. Here's how we'll handle it:
1. Review the document
2. Get your approval
3. Send to legal department
4. Confirm delivery"

### Example 3: Delegated
**Request**: "Integrate with Salesforce API"

**CRE Resolution**:
- Class: `delegated`
- Format: `api_spec`

**Response**: "I'll prepare instructions for you to execute this via api_spec."

### Example 4: Cognitive
**Request**: "Explain how email automation works"

**CRE Resolution**:
- Class: `cognitive`
- Path: Generate response

**Response**: [Generated explanation about email automation]

## Implementation

**File**: `lib/executeos/capability-resolution.ts`

**Key Functions**:
- `resolveCapability()`: Main resolution function
- `checkTaskSafety()`: Safety checks
- `findNativeCapability()`: Find registered capability
- `classifyTaskType()`: Classify task type
- `getExecutionPathMessage()`: User-friendly message

**Integration**:
- Used in `conversation-handler.ts` for EXECUTE mode
- Works with existing capability registry
- Maintains all safety checks

## Testing

**Test Coverage**:
- Tasks with no native capability must still complete meaningfully
- No task results in a dead end
- All capability classes tested
- Safety checks verified

**Test File**: `tests/capability-resolution.test.ts`

---

**Status**: ✅ Implemented

**Principle**: Universal task handling, not universal automation.
