# Xero Passive Integration Example

Complete example showing how to integrate ExecutionOS with Xero in passive mode.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set environment variables
export EXECUTIONOS_ORGANIZATION_ID="your-org-id"
export EXECUTIONOS_EXTERNAL_SYSTEM="xero"
export EXECUTIONOS_API_URL="https://api.executionos.com"
export EXECUTIONOS_API_KEY="your-api-key"
export XERO_TENANT_ID="your-tenant-id"
export XERO_ACCESS_TOKEN="your-access-token"

# 3. Deploy mirror worker
npm run deploy

# 4. Test replay
npm run test:replay
```

## What Gets Deleted

- ❌ Invoice payment workflows
- ❌ Status polling jobs
- ❌ Reconciliation logic
- ❌ Retry logic

## Files

- `adapter.ts` - Xero adapter implementation
- `test-replay.ts` - Replay determinism test
