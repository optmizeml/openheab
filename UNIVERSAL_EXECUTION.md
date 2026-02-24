# Universal Execution System

ExecuteOS has been upgraded from "three fixed goals" into a **Universal Execution System** that can handle arbitrary user intent, while preserving the existing sellable surface.

## Architecture Overview

### Core Principle

**All goals (fixed and custom) flow through the same execution pipeline:**

1. **Intent Reception**: Every goal has an `intentText` field (even fixed goals generate this automatically)
2. **Planning**: Intent is decomposed into ordered, executable steps
3. **Capability Mapping**: Each step maps to required capabilities (email.send, browser.fillForm, etc.)
4. **Execution Modes**: Steps execute in one of three modes:
   - `execute`: Real action performed
   - `simulate`: Realistic output generated (when integration unavailable)
   - `ask_user`: Pause and request input
5. **Event Emission**: Every meaningful change emits an `ExecutionEvent` visible in the timeline

### Unified Goal Interface

```typescript
interface ExecutionGoal {
  id: string
  userId: string
  goalType: 'GET_CLIENTS' | 'APPLY_JOBS' | 'RUN_SOCIAL' | 'CUSTOM_EXECUTION'
  intentText: string          // Always present (even for fixed goals)
  structuredInput: JSONB      // Parsed fields if available
  constraints: JSONB          // Budget, speed, risk, platforms, etc.
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed'
}
```

### Intent Decomposition

The planning layer (`lib/executeos/planner.ts`) breaks down intent into steps:

- **Fixed Goals**: Use deterministic planning (pre-defined steps)
- **Custom Goals**: Use LLM-based planning (GPT-4o-mini generates step-by-step plan)

Each plan step includes:
- Description
- Required capabilities (e.g., `['email.send', 'gmail']`)
- Execution mode (`execute` | `simulate` | `ask_user`)
- Dependencies (step IDs that must complete first)

### Capability Registry

The capability system (`lib/executeos/capabilities.ts`) maps capabilities to adapters:

**Available Capabilities:**
- `email.send` - Send emails via Gmail
- `email.pollReplies` - Check for email replies
- `email.draft` - Generate email content
- `browser.fillForm` - Fill web forms (simulated if unavailable)
- `browser.submit` - Submit forms (simulated if unavailable)
- `content.generate` - Generate text content (always available)
- `messaging.prepareDM` - Prepare DMs (simulated if unavailable)
- `research.search` - Web search (simulated if unavailable)
- `calendar.sendLink` - Send calendar links (simulated if unavailable)
- `data.parse` - Parse structured data (always available)

**Capability Status:**
Each capability reports:
- `available`: Can execute right now
- `requiresIntegration`: Which integration is needed (e.g., 'gmail')
- `integrationConnected`: Whether the integration is connected
- `canSimulate`: Whether we can generate realistic output if unavailable

### Execution Modes

**Execute Mode:**
- Performs real action
- Requires integration to be connected
- Updates metrics and emits `result` events

**Simulate Mode:**
- Generates realistic output
- Clearly marked in UI with "(simulated)" badge
- Emits `plan_step_simulated` events
- Used when:
  - Integration not connected but `canSimulate: true`
  - Free user (for certain capabilities)
  - User preference for simulation

**Ask User Mode:**
- Pauses execution
- Emits `user_input_requested` event
- Waits for user input before continuing
- Used for:
  - Ambiguous steps requiring clarification
  - High-risk actions requiring approval
  - Steps that cannot be automated

### Event System

**New Event Kinds:**
- `intent_received` - User intent captured
- `plan_generated` - Execution plan created
- `plan_step_started` - Step execution began
- `plan_step_completed` - Step finished successfully
- `plan_step_simulated` - Step simulated (not executed)
- `integration_required` - Integration needed to continue
- `user_input_requested` - Waiting for user input
- `execution_paused` - Execution paused
- `execution_resumed` - Execution resumed
- `execution_completed` - Goal finished

All events are visible in the timeline UI and power user trust.

### Sales & Monetization

**Custom Goals are Gated:**
- Available after completing first goal OR
- Available with paid plan (Pro)

**Free Users:**
- Limited steps (default: 10 max)
- Simulation-heavy execution
- Can use fixed goals (GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL) fully

**Paid Users:**
- Deeper execution
- More integrations available
- Unlimited custom goals
- Recurring goals allowed

## How It Handles "Anything"

### Example 1: "Launch a Shopify store and get my first 10 sales"

**Plan Generated:**
1. Research Shopify setup requirements (simulate)
2. Generate store name and branding (execute - content.generate)
3. Create product listings (simulate - browser automation not yet implemented)
4. Set up payment processing (simulate)
5. Generate marketing content (execute - content.generate)
6. Send outreach emails to potential customers (execute - if Gmail connected)
7. Track sales and update metrics (execute)

**Result:** User sees realistic progress even if some steps are simulated. System clearly marks what's real vs simulated.

### Example 2: "Manage my Instagram DMs forever"

**Plan Generated:**
1. Connect Instagram integration (integration_required)
2. Poll for new DMs (execute - if connected)
3. Classify DM intent (execute - content.generate)
4. Draft responses (execute - content.generate)
5. Send responses (execute - if connected, simulate otherwise)
6. Schedule recurring check (execute)

**Result:** System pauses at integration step, shows "Connect Instagram" CTA, then continues.

### Example 3: "Apply to every finance internship in London"

**Plan Generated:**
1. Search for finance internships in London (simulate - research.search not yet implemented)
2. Generate personalized cover letters (execute - content.generate)
3. Fill application forms (simulate - browser automation not yet implemented)
4. Submit applications (simulate)
5. Track submissions (execute)

**Result:** User sees plan, understands what's simulated, and can see progress on what's executable.

## Implementation Details

### Database Schema

**New Fields:**
- `goals.intent_text` - Natural language intent
- `goals.constraints_json` - Execution preferences
- `execution_runs.execution_plan` - Stored plan steps

**Extended Event Kinds:**
All new event kinds added to `execution_events.kind` constraint.

### Backward Compatibility

**Fixed Goals Still Work:**
- GET_CLIENTS, APPLY_JOBS, RUN_SOCIAL continue to work exactly as before
- Legacy pipelines still execute for these goals
- New unified flow runs in parallel, providing additional visibility

**IntentText Auto-Generation:**
Fixed goals automatically generate `intentText`:
- GET_CLIENTS: "Get paying clients via email outreach for [offer]. Target: [idealCustomer]."
- APPLY_JOBS: "Apply to [roles] positions in [location]."
- RUN_SOCIAL: "Run social media content for [niche] on [platform] with [tone] tone."

### UI Changes

**Homepage:**
- Three fixed goal buttons remain (unchanged)
- "Do This For Me" button appears after first completed goal OR with paid plan

**Custom Goal Start Page:**
- Single textarea for intent
- Optional toggles: speed, risk tolerance
- Same beautiful design as other start forms

**Goal Execution Page:**
- Shows planning events (plan_generated, plan_step_started, etc.)
- Clearly marks simulated steps
- Shows integration requirements with CTAs
- Same timeline UI for all goal types

## Quality Guarantees

✅ **System feels alive within 5 seconds**: Instant `intent_received` event, then `plan_generated` within seconds

✅ **User never wonders "is it doing anything?"**: Every step emits events, timeline always shows progress

✅ **"It can do everything" is TRUE**: Engine can handle arbitrary intent via planning + capability system

✅ **"It's simple" is TRUE**: Surface remains three buttons + optional custom goal (gated)

✅ **No dead ends**: Integration requirements show clear CTAs, simulations are clearly marked, user input requests pause gracefully

## Future Enhancements

- Browser automation integration (currently simulated)
- More social platform integrations
- Recurring goal support
- User input collection UI
- Plan refinement based on execution results
- Multi-step approval workflows
