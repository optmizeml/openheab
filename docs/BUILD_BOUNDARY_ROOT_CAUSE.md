# Build Boundary Root Cause Analysis

## Error Chain

```
components/executeos/chat-interface.tsx ("use client")
  ↓ imports
components/executeos/undo-mitigation-ui.tsx ("use client")
  ↓ imports
lib/executeos/action-reversal-engine.ts
  ↓ imports
lib/supabase/server.ts (uses next/headers - SERVER ONLY)
```

## Root Cause

`lib/executeos/action-reversal-engine.ts` imports `@/lib/supabase/server` which uses `next/headers`. This file is imported by `undo-mitigation-ui.tsx` (a client component), which is imported by `chat-interface.tsx` (also a client component).

## Solution

Move Supabase server calls from `action-reversal-engine.ts` to API routes, or make the functions that use Supabase server-only and call them via API routes from client components.
