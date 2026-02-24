# Threading Acceptance Tests

## Overview

Phase 4 implements chat threading to organize responsibilities/goals into conversational threads, enabling long-term usability with many responsibilities while maintaining the chat-first UX.

---

## Test Cases

### TC1: Thread List Display

**Given**: User has multiple goals/responsibilities  
**When**: User opens the chat interface  
**Then**:
- Thread switcher dropdown shows all goals as threads
- Threads are sorted by latest activity (updated_at or created_at)
- Each thread shows: intent_text (or type) and status
- Default view shows "All" threads

**Acceptance Criteria**:
- ✅ `/api/goals` endpoint is called on mount
- ✅ Threads are sorted by `updated_at` DESC, fallback to `created_at`
- ✅ Thread metadata includes: `id`, `intent_text`, `type`, `status`, `updated_at`, `created_at`

---

### TC2: Thread Filtering

**Given**: User has goals with different statuses  
**When**: User clicks filter chips (All, Current, Needs you, Completed)  
**Then**:
- **All**: Shows all threads (no status filter)
- **Current**: Shows only threads with status `running` or `pending`
- **Needs you**: Shows only threads with status `paused` (blocked/needs approval)
- **Completed**: Shows only threads with status `completed`

**Acceptance Criteria**:
- ✅ Filter chips are visible above chat
- ✅ Active filter is highlighted (default variant)
- ✅ `/api/goals?status=...` is called with correct filter
- ✅ Thread list updates immediately

---

### TC3: Thread Selection

**Given**: User has multiple threads  
**When**: User selects a thread from the dropdown  
**Then**:
- Selected thread is highlighted in dropdown
- Chat messages are filtered to show only messages for that thread
- Thread name appears in dropdown trigger: "Thread: <intent_text>"
- Context capsule updates to show selected thread's context

**Acceptance Criteria**:
- ✅ `selectedThreadId` state is updated
- ✅ `filteredMessages` only includes messages with matching `goalId` or no `goalId`
- ✅ Thread switcher shows selected thread name
- ✅ Context capsule receives `activeGoalId={selectedThreadId}`

---

### TC4: New Responsibility Creation

**Given**: User wants to create a new responsibility  
**When**: User clicks "New responsibility" in thread dropdown  
**Then**:
- `selectedThreadId` is set to `null`
- Input field is cleared
- User can type a new intent
- When submitted, new goal is created and automatically selected

**Acceptance Criteria**:
- ✅ "New responsibility" option appears in dropdown (with separator)
- ✅ Clicking it clears `selectedThreadId` and `input`
- ✅ New goal creation sets `selectedThreadId` to new goal's ID
- ✅ Thread list refreshes to include new thread

---

### TC5: Message Filtering by Thread

**Given**: User has messages from multiple threads  
**When**: User selects a specific thread  
**Then**:
- Only messages with matching `goalId` are displayed
- Messages without `goalId` (system-wide) are also shown
- Messages from other threads are hidden

**Acceptance Criteria**:
- ✅ `filteredMessages = messages.filter(m => m.goalId === selectedThreadId || !m.goalId)`
- ✅ When `selectedThreadId` is `null`, all messages are shown
- ✅ Message list updates immediately on thread selection

---

### TC6: Auto-Selection of First Thread

**Given**: User has threads but none selected  
**When**: Threads are loaded  
**Then**:
- First thread (by activity) is automatically selected
- Chat shows messages for that thread

**Acceptance Criteria**:
- ✅ If `selectedThreadId === null` and `threads.length > 0`, set `selectedThreadId = threads[0].id`
- ✅ Only happens on initial load, not on filter changes

---

### TC7: Thread Sorting by Activity

**Given**: User has multiple threads with different update times  
**When**: Threads are loaded  
**Then**:
- Threads are sorted by `updated_at` DESC (most recent first)
- If `updated_at` is null, use `created_at` DESC
- Thread list in dropdown reflects this order

**Acceptance Criteria**:
- ✅ Sort function: `(a, b) => (b.updated_at || b.created_at) - (a.updated_at || a.created_at)`
- ✅ Threads appear in dropdown in this order

---

## UI/UX Requirements

### Thread Switcher
- **Location**: Above chat messages, below header
- **Component**: DropdownMenu with Button trigger
- **Display**: "Thread: <intent_text or type or 'All'>"
- **Content**: List of threads with intent_text/type and status
- **Action**: "New responsibility" option at bottom (with separator)

### Filter Chips
- **Location**: Right side of thread switcher row
- **Component**: Buttons with variant based on active state
- **Options**: All, Current, Needs you, Completed
- **Styling**: Active = `default` variant, Inactive = `ghost` variant

### Rules
- ✅ No sidebar
- ✅ No dashboard
- ✅ Just chips + thread selector
- ✅ Chat-first: everything else is contextual

---

## API Requirements

### GET `/api/goals`
- **Query Params**:
  - `status`: Optional comma-separated list (e.g., `status=running,pending`)
- **Response**: `{ ok: true, goals: Array<Goal>, requestId: string }`
- **Goal Fields Required**:
  - `id`: UUID
  - `intent_text`: string (or null)
  - `type`: string (GET_CLIENTS, APPLY_JOBS, etc.)
  - `status`: string (running, pending, paused, completed)
  - `updated_at`: ISO timestamp
  - `created_at`: ISO timestamp

---

## Implementation Checklist

- ✅ Thread state management (`threads`, `selectedThreadId`, `threadFilter`)
- ✅ Thread loading on mount and filter change
- ✅ Thread sorting by latest activity
- ✅ Thread switcher dropdown UI
- ✅ Filter chips UI (All, Current, Needs you, Completed)
- ✅ Message filtering by selected thread
- ✅ Auto-selection of first thread
- ✅ "New responsibility" option
- ✅ Context capsule integration
- ✅ API integration with `/api/goals`

---

## Edge Cases

1. **No threads**: Show "All" in switcher, no dropdown items, show empty state in chat
2. **No selected thread**: Show all messages, context capsule shows default state
3. **Thread deleted**: If selected thread is deleted, auto-select first available or set to null
4. **Filter returns empty**: Show empty thread list, allow "New responsibility"
5. **Concurrent updates**: Thread list refreshes on filter change, but selection persists if thread still exists

---

## Future Enhancements

1. **Thread Search**: Add search input in dropdown to filter threads by name
2. **Thread Archiving**: Allow archiving completed threads (hide from default view)
3. **Thread Pinning**: Pin important threads to top of list
4. **Thread Groups**: Group threads by category (Work, Personal, etc.)
5. **Thread Notifications**: Show unread count or badge for threads with new activity
