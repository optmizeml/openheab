# Cookies() Build Crash — Import-Time Trace

## Summary

**Error:** `Invariant: cookies() expects to have requestAsyncStorage, none available.`  
**When:** During Next.js "Collecting page data" (static analysis / route loading).  
**Route:** `/api/cron/guarantee-maintenance` → `app/api/cron/guarantee-maintenance/route.ts`

## Route file

- **File:** `app/api/cron/guarantee-maintenance/route.ts`
- **Direct imports:**
  1. `NextRequest`, `NextResponse` from `next/server`
  2. `createClient` from `@/lib/supabase/server`
  3. `maintainAllGuarantees` from `@/lib/guarantee/maintenance-engine`
  4. `compileGuaranteesFromBehavior`, `storeGuaranteeSuggestions` from `@/lib/guarantee/guarantee-compiler`
  5. `checkTrustTransition` from `@/lib/guarantee/trust-transition`
  6. `RouteClassification` from `@/lib/protocol/assert-route-classification`

## Import chain that triggers cookies() at import time

1. **Route** imports **`@/lib/guarantee/maintenance-engine`**.
2. **`lib/guarantee/maintenance-engine.ts`** does:
   - `import { createClient } from '@/lib/supabase/server'`
   - **At module scope (line 12):** `const supabase = createClient()` ← **runs when the module is loaded**
3. **`lib/supabase/server.ts`** does:
   - `import { cookies } from 'next/headers'`
   - Inside `createClient()` (line 15): `const cookieStore = cookies()` ← **requires request context**

When Next loads the cron route module for "Collecting page data", there is no request context, so any call to `cookies()` (or to a function that calls it) at **import/evaluation time** throws the invariant.

## Exact file/line calling cookies() during import

- **File:** `lib/guarantee/maintenance-engine.ts`  
- **Line:** **12**  
- **Code:** `const supabase = createClient()`  
- **Reason:** This runs at **module scope**, so as soon as the route (or any other module) imports `maintenance-engine`, `createClient()` is executed. That in turn calls `cookies()` in `lib/supabase/server.ts` (line 15), which requires `requestAsyncStorage` and is not available at build/import time.

## Fix applied

- **Phase 2 (Fix):**
  1. Removed the module-scope `const supabase = createClient()` from `lib/guarantee/maintenance-engine.ts`. All usage was inside `maintainGuarantee()`, which already had its own client in the request path. The top-level variable was unused (shadowed) and was the sole cause of import-time `cookies()`.
  2. `maintainGuarantee(guaranteeId, supabase?)` and `maintainAllGuarantees(userId, supabase?)` now accept an optional Supabase client; when provided (e.g. by cron), that client is used instead of calling `createClient()`.
  3. `app/api/cron/guarantee-maintenance/route.ts` was updated to use `createServiceClient()` (no cookies/session) and to pass that client into `maintainAllGuarantees(userId, supabase)`, so the cron path does not depend on request cookies/session auth.
