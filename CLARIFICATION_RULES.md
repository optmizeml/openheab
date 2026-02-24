# Clarification Rules

## Perfection Criteria

### Rules

1. **Ask at most ONE question if possible**
   - Multiple questions feel defensive
   - One well-crafted question is better than many

2. **Provide 2–6 suggested answer chips**
   - Too few: Not helpful
   - Too many: Overwhelming
   - 2–6 is the sweet spot

3. **Chips must map deterministically to routing changes**
   - Each chip must specify what changes
   - `wouldChange.intentMode`: How mode changes
   - `wouldChange.executionEligibility`: How eligibility changes

4. **Explain what will happen after the choice in ONE sentence**
   - `explanation`: What will happen
   - Keep it concise and clear

5. **Feel helpful, not defensive**
   - Tone: "I want to help"
   - Not: "I don't understand"
   - Not: "This is ambiguous"

## Chip Design

### Structure

```typescript
{
  label: string,           // User-facing text
  value: string,           // Internal identifier
  explanation: string,    // What will happen
  wouldChange: {
    intentMode?: 'THINK' | 'PREPARE' | 'EXECUTE',
    executionEligibility?: 'allowed' | 'blocked' | 'needs_approval' | 'needs_clarification'
  }
}
```

### Examples

**Ambiguous "get me clients"**:
```typescript
[
  {
    label: 'Just write it',
    value: 'think',
    explanation: 'I\'ll write a script or strategy right now',
    wouldChange: { intentMode: 'THINK', executionEligibility: 'blocked' }
  },
  {
    label: 'Write + plan',
    value: 'prepare',
    explanation: 'I\'ll create an outreach plan',
    wouldChange: { intentMode: 'PREPARE', executionEligibility: 'blocked' }
  },
  {
    label: 'Actually do it',
    value: 'execute',
    explanation: 'I\'ll start outreach (after you provide details)',
    wouldChange: { intentMode: 'EXECUTE', executionEligibility: 'needs_clarification' }
  }
]
```

**Missing inputs "send emails"**:
```typescript
[
  {
    label: 'Just write the email',
    value: 'think',
    explanation: 'I\'ll write the email content',
    wouldChange: { intentMode: 'THINK', executionEligibility: 'blocked' }
  },
  {
    label: 'Send to specific people',
    value: 'execute',
    explanation: 'I\'ll send after you provide recipients',
    wouldChange: { intentMode: 'EXECUTE', executionEligibility: 'needs_clarification' }
  }
]
```

## When to Clarify

### Triggers

1. **Low Confidence** (< 0.85)
   - Mode confidence < 0.85
   - Domain confidence < 0.85
   - Risk level confidence < 0.85

2. **Ambiguous Intent**
   - "get me clients"
   - "reach out to people"
   - "do everything"
   - "help me sell"

3. **Missing Critical Inputs**
   - "send emails" (no recipients)
   - "book meeting" (no time/date)
   - "apply to jobs" (no resume)

4. **High Risk Without Approval**
   - Irreversible actions
   - Large-scale operations
   - Reputation-damaging actions

5. **Mixed Intent**
   - "write and send"
   - "draft and post"
   - "plan and execute"

## Clarification Question Format

### Good Examples

✅ "I want to help. What would you like me to do?"
✅ "Should I write this, plan it, or actually do it?"
✅ "I can write the email. If you want me to send it, who should I send it to?"
✅ "I can create a plan. If you want me to execute it, what's the scope?"

### Bad Examples

❌ "I don't understand what you want."
❌ "This is ambiguous."
❌ "Please clarify your request."
❌ "What do you mean?"

## Implementation

**File**: `lib/executeos/universal-classifier.ts`

**Function**: `classifyUniversalTask()`

**Output**: `clarificationNeeded`, `clarificationQuestion`, `clarificationOptions`

**UI**: Chips rendered in chat interface, clicking chip sends value as user message

---

**Status**: ✅ Implemented
