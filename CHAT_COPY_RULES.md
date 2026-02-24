# Chat Copy Rules
**Phase 4: Chat Trust Polish**

## Core Principles

1. **No Jargon**: Use simple, everyday language
2. **No System Language**: Never say "execution blocked" or "capability not available"
3. **Short Sentences**: One idea per sentence
4. **Calm Tone**: Never alarmist, always helpful
5. **Clear Reason**: Every pause has a clear, actionable reason

---

## Message Patterns

### ❌ BAD → ✅ GOOD

#### Integration Missing
- ❌ "Execution blocked due to missing integration"
- ❌ "Gmail integration not connected"
- ❌ "Capability not available: email.send requires gmail"
- ✅ "I paused because I need Gmail to continue."
- ✅ "I need Gmail to send emails. Connect it to continue."

#### Approval Required
- ❌ "Approval required for email.send"
- ❌ "High-risk action requires explicit user approval"
- ❌ "This action requires approval before execution"
- ✅ "I need your approval before I send this email."
- ✅ "I'll wait for your approval before I continue."

#### Cap Reached
- ❌ "Daily email cap reached (10/10)"
- ❌ "Execution cap exceeded"
- ❌ "Upgrade required to continue"
- ✅ "You've reached your daily limit of 10 emails. Upgrade to send more."
- ✅ "I've hit your daily limit. Upgrade to continue."

#### Error/Failure
- ❌ "Failed to execute email.send: Gmail API error"
- ❌ "Execution failed: Token refresh error"
- ❌ "Capability execution error"
- ✅ "I couldn't send that email. Your Gmail connection may have expired. Please reconnect."
- ✅ "Something went wrong. I'll try again in a moment."

#### Token Refresh
- ❌ "Failed to refresh Google token. Please reconnect your account."
- ✅ "Your Google connection expired. Please reconnect to continue."

#### Do-Not-Contact
- ❌ "Email blocked: recipient on do-not-contact list"
- ✅ "I can't send to that email. It's on your do-not-contact list."

#### Bounce Rate
- ❌ "High bounce rate detected (12.5%). Pausing outreach for reputation safety."
- ✅ "I'm pausing email sends. Your bounce rate is high, which can hurt your sender reputation."

#### Low Reply Rate
- ❌ "Low reply rate (1.2%). Pausing outreach to review messaging."
- ✅ "I'm pausing email sends. Your reply rate is low. Consider improving your subject lines."

---

## Event-to-Message Conversion Rules

### `execution_paused`
**Pattern**: "I paused because [reason]. [Action]."

**Examples**:
- "I paused because I need Gmail to continue. Connect Gmail to resume."
- "I paused because you've reached your daily limit. Upgrade to continue."
- "I paused because that email is blocked. Remove it from your do-not-contact list."

### `assisted_execute_ready`
**Pattern**: "I need your approval before I [action]."

**Examples**:
- "I need your approval before I send this email."
- "I need your approval before I submit this form."
- "I need your approval before I create this calendar event."

### `error`
**Pattern**: "I couldn't [action]. [Reason]. [What to do]."

**Examples**:
- "I couldn't send that email. Your Gmail connection expired. Please reconnect."
- "I couldn't create that calendar event. Google Calendar isn't connected. Connect it to continue."

### `integration_required`
**Pattern**: "I need [integration] to [action]. Connect it to continue."

**Examples**:
- "I need Gmail to send emails. Connect it to continue."
- "I need Google Calendar to schedule meetings. Connect it to continue."

### `upgrade_required`
**Pattern**: "You've reached your [limit type] limit. Upgrade to [tier] to continue."

**Examples**:
- "You've reached your daily email limit. Upgrade to PRO to continue."
- "You've reached your execution limit. Upgrade to ELITE to continue."

### `cap_reached`
**Pattern**: "You've reached your daily limit of [number] [actions]. Upgrade to send more."

**Examples**:
- "You've reached your daily limit of 10 emails. Upgrade to send more."
- "You've reached your daily limit of 5 executions. Upgrade to continue."

---

## Message Templates

### Paused (Integration)
```
I paused because I need [integration] to continue.
Connect [integration] to resume.
```

### Paused (Approval)
```
I need your approval before I [action].
[Preview of action]
```

### Paused (Cap)
```
You've reached your daily limit of [number] [actions].
Upgrade to [tier] to continue.
```

### Error (Connection)
```
I couldn't [action]. Your [integration] connection expired.
Please reconnect to continue.
```

### Error (Generic)
```
I couldn't [action]. I'll try again in a moment.
```

### Success
```
✓ [Action completed]
```

### Progress
```
[What I'm doing now]
```

---

## Implementation Checklist

- [ ] Update all `execution_paused` messages
- [ ] Update all `assisted_execute_ready` messages
- [ ] Update all `error` messages
- [ ] Update all `integration_required` messages
- [ ] Update all `upgrade_required` messages
- [ ] Update all `cap_reached` messages
- [ ] Update event-to-message conversion in `chat-interface.tsx`
- [ ] Test all message types in QA scenarios

---

## Examples by Event Type

### `execution_paused`
**Current**: "Execution blocked due to missing integration"  
**New**: "I paused because I need Gmail to continue. Connect Gmail to resume."

### `assisted_execute_ready`
**Current**: "Approval required for email.send"  
**New**: "I need your approval before I send this email."

### `error`
**Current**: "Failed to execute email.send: Gmail API error"  
**New**: "I couldn't send that email. Your Gmail connection may have expired. Please reconnect."

### `integration_required`
**Current**: "Gmail integration not connected"  
**New**: "I need Gmail to send emails. Connect it to continue."

### `upgrade_required`
**Current**: "Upgrade required to continue"  
**New**: "You've reached your daily limit. Upgrade to PRO to continue."

---

## Testing

All messages should be tested in QA scenarios:
- Scenario A: Integration missing → Clear pause message
- Scenario C: Approval required → Clear approval message
- Scenario E: Cap reached → Clear upgrade message
