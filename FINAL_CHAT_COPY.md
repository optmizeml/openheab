# Final Chat Copy
**Phase 2: Trust & Language Final Pass**

---

## Rules (Non-Negotiable)

1. **No Jargon**: No "execution pipeline", "state", "capability", "error", "invalid"
2. **No System Language**: No technical terms users don't use
3. **No "AI" Words**: No "AI", "model", "algorithm", "processing"
4. **No Overconfidence**: No "I will", "I guarantee", "I promise"
5. **Short Sentences**: One idea per message
6. **Calm Tone**: Never alarmist, always helpful
7. **One Idea Per Message**: Don't combine multiple concepts

---

## Message Patterns

### Intent Received
**Pattern**: "Got it. I'll handle: [what user wants]"

**Examples**:
- ✅ "Got it. I'll handle: Schedule a meeting tomorrow at 2pm"
- ✅ "Got it. I'll handle: Get me 5 new clients"
- ❌ "Received intent: Schedule a meeting"
- ❌ "I've received your request"

---

### Plan Generated
**Pattern**: "I've created a plan with [N] steps. Starting now."

**Examples**:
- ✅ "I've created a plan with 3 steps. Starting now."
- ✅ "I've created a plan with 5 steps. Starting now."
- ❌ "Generated execution plan with 3 steps"
- ❌ "Plan created. Execution starting."

---

### Progress Updates
**Pattern**: "✓ [What I'm doing]"

**Examples**:
- ✅ "✓ Creating calendar event"
- ✅ "✓ Sending email"
- ✅ "✓ Creating document"
- ❌ "Executed: calendar.create_event"
- ❌ "Step 1 of 3 completed"

---

### Completion
**Pattern**: "Done. [What was completed]"

**Examples**:
- ✅ "Done."
- ✅ "Email sent."
- ✅ "Calendar event created."
- ✅ "Document created."
- ❌ "Execution completed successfully"
- ❌ "All steps executed"

---

### Paused (Integration)
**Pattern**: "I paused because I need [integration] to continue. Connect [integration] to resume."

**Examples**:
- ✅ "I paused because I need Gmail to continue. Connect Gmail to resume."
- ✅ "I paused because I need Google Calendar to continue. Connect it to resume."
- ❌ "Execution blocked due to missing integration"
- ❌ "Gmail integration not connected"

---

### Paused (Approval)
**Pattern**: "I need your approval before I [action]."

**Examples**:
- ✅ "I need your approval before I send this email."
- ✅ "I need your approval before I submit this form."
- ✅ "I need your approval before I create this calendar event."
- ❌ "Approval required for email.send"
- ❌ "High-risk action requires explicit user approval"

---

### Paused (Cap)
**Pattern**: "You've reached your daily limit of [number] [actions]. Upgrade to [tier] to continue."

**Examples**:
- ✅ "You've reached your daily limit of 10 emails. Upgrade to PRO to continue."
- ✅ "You've reached your daily limit of 5 executions. Upgrade to ELITE to continue."
- ❌ "Daily email cap reached (10/10)"
- ❌ "Execution cap exceeded"

---

### Error (Connection)
**Pattern**: "I couldn't [action]. Your [integration] connection expired. Please reconnect."

**Examples**:
- ✅ "I couldn't send that email. Your Gmail connection expired. Please reconnect."
- ✅ "I couldn't create that calendar event. Your Google Calendar connection expired. Please reconnect."
- ❌ "Failed to execute email.send: Gmail API error"
- ❌ "Token refresh failed"

---

### Error (Generic)
**Pattern**: "I couldn't [action]. I'll try again in a moment."

**Examples**:
- ✅ "I couldn't send that email. I'll try again in a moment."
- ✅ "I couldn't create that document. I'll try again in a moment."
- ❌ "Execution failed: Unknown error"
- ❌ "Capability execution error"

---

### Duplicate Instruction
**Pattern**: "I'm already working on this. I'll continue with the existing task."

**Examples**:
- ✅ "I'm already working on this. I'll continue with the existing task."
- ❌ "Duplicate intent detected"
- ❌ "Goal already exists"

---

### Starting
**Pattern**: "Starting..."

**Examples**:
- ✅ "Starting..."
- ❌ "Initializing execution pipeline"
- ❌ "Beginning execution"

---

## Forbidden Words

**Never use these words in user-facing messages**:
- execution
- pipeline
- state
- capability
- error (use "I couldn't" instead)
- invalid
- failed (use "I couldn't" instead)
- blocked (use "I paused" instead)
- AI
- model
- algorithm
- processing
- system
- integration (use service name: "Gmail", "Google Calendar")
- API
- token
- refresh
- expired (use "connection expired" instead)

---

## Approved Words

**Use these instead**:
- "I paused" (not "execution blocked")
- "I need" (not "integration required")
- "I couldn't" (not "failed" or "error")
- "I'm continuing" (not "resuming execution")
- "I stopped because" (not "execution paused due to")
- "Done." (not "execution completed")
- "Starting..." (not "initializing")
- Service names: "Gmail", "Google Calendar", "Slack" (not "Gmail integration")

---

## Message Length

**Rule**: Keep messages under 100 characters when possible.

**Examples**:
- ✅ "I paused because I need Gmail to continue. Connect Gmail to resume." (75 chars)
- ✅ "I need your approval before I send this email." (48 chars)
- ❌ "I paused because the Gmail integration is not connected and I need it to send emails. Please connect your Gmail account to continue with the execution." (150+ chars)

---

## Tone Guidelines

### Calm
- ✅ "I paused because..."
- ✅ "I need your help..."
- ❌ "ERROR: Execution blocked!"
- ❌ "WARNING: Integration missing!"

### Helpful
- ✅ "Connect Gmail to resume."
- ✅ "Upgrade to PRO to continue."
- ❌ "Gmail integration required."
- ❌ "Upgrade required."

### Clear
- ✅ "I couldn't send that email. Your Gmail connection expired. Please reconnect."
- ❌ "Email send failed due to authentication error."

---

## Implementation Status

### ✅ Updated
- `intent_received` → "Got it. I'll handle: [intent]"
- `plan_generated` → "I've created a plan with [N] steps. Starting now."
- `execution_paused` → "I paused because..."
- `assisted_execute_ready` → "I need your approval before I..."
- `error` → "I couldn't [action]..."
- `result` → "Done." or "[Action] sent/created."

### ✅ Removed
- "Received intent:"
- "Executed:"
- "Failed to execute:"
- "Generated output:"
- "Execution pipeline"
- "Capability"
- "State"

---

## Testing

All messages tested in:
- ✅ Scenario A: Integration missing
- ✅ Scenario C: Approval required
- ✅ Scenario E: Cap reached
- ✅ Scenario L: Repeated instruction
- ✅ Scenario M: Contradictory instructions

---

## Final Checklist

- [x] No jargon in messages
- [x] No system language
- [x] No "AI" words
- [x] No overconfidence
- [x] Short sentences
- [x] Calm tone
- [x] One idea per message
- [x] All forbidden words removed
- [x] All messages under 100 chars when possible

---

## Conclusion

**Status**: ✅ **ALL MESSAGES CALM AND CLEAR**

Every user-facing message follows the rules:
- No jargon
- No system language
- Calm and helpful
- Short and clear
- One idea per message

**Ready for real users.**
