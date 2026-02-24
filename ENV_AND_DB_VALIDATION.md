# Environment & Database Validation

## Overview

Boot-time validator that checks all required environment variables and database tables before the application starts.

## Implementation

### Files

- `lib/validation/env-validator.ts` - Environment variable validation
- `lib/validation/db-validator.ts` - Database table and RLS validation
- `lib/validation/boot-validator.ts` - Combined boot validation
- `app/api/healthz/route.ts` - Health check endpoint (includes validation)
- `app/dev/perf/page.tsx` - Dev panel showing validation status

## Required Environment Variables

### Core (Required)

- `NEXT_PUBLIC_SUPABASE_URL` - Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` - Supabase anon key
- `SUPABASE_SERVICE_ROLE_KEY` - Supabase service role key
- `OPENAI_API_KEY` - OpenAI API key

### Integrations (Optional)

- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` - Google OAuth
- `SLACK_CLIENT_ID` / `SLACK_CLIENT_SECRET` - Slack OAuth
- `NOTION_CLIENT_ID` / `NOTION_CLIENT_SECRET` - Notion OAuth

### Optional

- `SERPAPI_API_KEY` or `SEARCH_API_KEY` - Web search
- `BETA_STRICT` - Beta strict mode flag

## Required Database Tables

### Core Tables

- `users`
- `goals`
- `execution_runs`
- `execution_steps`
- `conversation_turns`
- `events`

### Connector Tables

- `oauth_connections`
- `api_key_connections`
- `connector_proofs`
- `connector_status`

### Proof & Compliance Tables

- `action_approvals`
- `proof_bundles`
- `user_compliance`

### Intelligence Tables

- `user_calibration`
- `learned_rules`
- `user_feedback`

### Beta Tables

- `beta_interactions`
- `beta_telemetry`

## RLS Policies

RLS must be enabled on critical tables:
- `users`
- `goals`
- `execution_runs`
- `oauth_connections`
- `api_key_connections`
- `connector_proofs`
- `action_approvals`
- `proof_bundles`

## Health Check Endpoint

**URL**: `/api/healthz`

**Response** (OK):
```json
{
  "status": "ok",
  "timestamp": "2024-01-01T00:00:00Z",
  "validation": {
    "env": {
      "core": "ok",
      "integrations": 0,
      "optional": 0
    },
    "db": {
      "tables": { "total": 20, "missing": 0 },
      "rls": { "enabled": 8, "missing": 0 }
    },
    "connectors": {
      "configured": 3,
      "missing": 5
    }
  }
}
```

**Response** (Degraded):
```json
{
  "status": "degraded",
  "timestamp": "2024-01-01T00:00:00Z",
  "validation": {
    "env": {
      "valid": false,
      "errors": ["Missing required env var: OPENAI_API_KEY"],
      "warnings": []
    },
    "db": {
      "valid": false,
      "errors": ["Table does not exist: connector_proofs"]
    }
  },
  "message": "=== Boot Validation ===\n..."
}
```

## Dev Panel

**URL**: `/dev/perf`

Shows:
- Boot validation status
- Environment variable status
- Database table status
- Connector configuration status

## Usage

### In Application Startup

```typescript
import { validateBoot } from '@/lib/validation/boot-validator'

const validation = await validateBoot()
if (!validation.valid) {
  console.error('Boot validation failed:', validation)
  // Handle failure
}
```

### In Health Check

The `/api/healthz` endpoint automatically runs validation and returns status.

## Status

✅ **Complete**: Environment & Database Validation
- Environment variable validation
- Database table validation
- RLS policy validation
- Health check endpoint
- Dev panel integration

---

**Files**:
- `lib/validation/env-validator.ts`
- `lib/validation/db-validator.ts`
- `lib/validation/boot-validator.ts`
- `app/api/healthz/route.ts`
- `app/dev/perf/page.tsx`
