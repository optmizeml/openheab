# Okta Passive Integration Example

Complete example showing how to integrate ExecutionOS with Okta in passive mode.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set environment variables
export EXECUTIONOS_ORGANIZATION_ID="your-org-id"
export EXECUTIONOS_EXTERNAL_SYSTEM="okta"
export EXECUTIONOS_API_URL="https://api.executionos.com"
export EXECUTIONOS_API_KEY="your-api-key"
export OKTA_DOMAIN="your-domain.okta.com"
export OKTA_API_TOKEN="your-api-token"

# 3. Deploy mirror worker
npm run deploy

# 4. Test replay
npm run test:replay
```

## What Gets Deleted

- ❌ Access control workflows
- ❌ Permission polling jobs
- ❌ Reconciliation logic
- ❌ Retry logic

## Files

- `adapter.ts` - Okta adapter implementation
- `test-replay.ts` - Replay determinism test
