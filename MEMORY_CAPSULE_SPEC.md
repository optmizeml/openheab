# Memory & Context Capsule Specification

## Overview

The Memory & Context Capsule system provides a lightweight, trust-building way for ExecuteOS to remember context and user preferences without becoming a complex settings app.

---

## 1. Context Capsule

### Location
- **Position**: Top of chat interface, above messages
- **Default State**: Collapsed (user can expand)
- **Visibility**: Always visible when there's an active goal, or shows default state

### Content (when expanded)

1. **Primary Intent**
   - Format: `"I understand you're trying to: <intent_text>"`
   - Source: `goals.intent_text` or `goals.type`
   - Fallback: "No active responsibility"

2. **Constraints**
   - Format: `"Constraints: Risk: <risk>, Budget: <budget>, Speed: <speed>"`
   - Source: `goals.input_json.riskTolerance`, `input_json.budget`, `input_json.speed`
   - Defaults: `risk: 'normal'`, `budget: 'none'`, `speed: 'normal'`

3. **Connected Integrations**
   - Format: `"Connected: Gmail ✅ / Calendar ⛔ / Browser ⛔"`
   - Source: Integration status checks (TODO: implement actual checks)
   - Icons: ✅ for connected, ⛔ for not connected

4. **Escalation Style**
   - Format: `"Escalation style: <style>"`
   - Source: User identity profile (future) or default "Normal"
   - Options: Normal, Aggressive, Conservative

### Implementation

- **Component**: `components/executeos/context-capsule.tsx`
- **API**: Fetches from `/api/goals/[id]` when `activeGoalId` is set
- **State**: Collapsible using `Collapsible` component from shadcn/ui
- **Updates**: Re-fetches when `activeGoalId` changes

### Privacy

- Never displays:
  - API keys
  - Tokens
  - Passwords
  - Personal data (emails, names) unless explicitly user-provided intent text

---

## 2. Memory System

### Chat Command

**Format**: `remember: <text>`

**Examples**:
- `remember: I prefer emails to be professional and concise`
- `remember: Always CC my manager on client communications`
- `remember: I work 9am-5pm EST`

### Storage

- **Table**: `user_memory`
- **Schema**:
  ```sql
  CREATE TABLE user_memory (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  );
  ```
- **RLS**: Users can only view/edit their own memories

### API

- **POST `/api/memory`**: Save a memory
  - Body: `{ text: string }`
  - Returns: `{ ok: true, message: 'Memory saved' }`
  
- **GET `/api/memory`**: Retrieve all user memories
  - Returns: `{ ok: true, memories: Array<{ id, text, created_at }> }`

### Usage in Planning

Memories are retrieved and included in the planning context when generating execution plans. This allows the system to respect user preferences automatically.

**Example**:
```
User memory: "I prefer emails to be professional and concise"
→ When drafting emails, the system will use this preference
```

### Privacy

- Memories are user-owned and editable
- No separate settings page (optional: add "Memory" section in Account modal)
- Never expose secrets/tokens in memory display

---

## 3. Integration Status (Future)

Currently, integration status is hardcoded to `false`. Future implementation should:

1. Check actual integration status from:
   - `user_integrations` table (if exists)
   - OAuth tokens in Supabase Auth metadata
   - Integration-specific status endpoints

2. Update Context Capsule to show real status:
   ```typescript
   const { data: integrations } = await supabase
     .from('user_integrations')
     .select('provider, status')
     .eq('user_id', userId)
   ```

---

## 4. Escalation Style (Future)

Escalation style determines how the system handles edge cases and failures:

- **Normal**: Standard escalation (ask user, pause, wait)
- **Aggressive**: Try multiple approaches, retry automatically
- **Conservative**: Always ask before risky actions

**Storage**: Could be stored in:
- `user_plans.escalation_style` (plan-level)
- `user_identity_profile.escalation_style` (user-level)
- Memory system (user-defined)

---

## Deliverable Checklist

- ✅ Context Capsule component created
- ✅ Context Capsule integrated into ChatInterface
- ✅ Memory API endpoint (`/api/memory`)
- ✅ Memory database migration (`020_user_memory.sql`)
- ✅ "remember:" command handler in ChatInterface
- ⏳ Integration status checks (TODO)
- ⏳ Escalation style storage/retrieval (TODO)
- ⏳ Memory usage in planning (TODO)

---

## Future Enhancements

1. **Memory Management UI**: Add a "Memory" section in Account modal to view/edit/delete memories
2. **Memory Categories**: Allow tagging memories (e.g., "email_preferences", "work_hours")
3. **Context Inference**: Automatically infer and store context from user interactions
4. **Memory Search**: Allow users to search their memories
5. **Memory Expiration**: Option to set expiration dates for temporary preferences
