# Jira Passive Integration Example

Complete example showing how to integrate ExecutionOS with Jira in passive mode.

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Set environment variables
export EXECUTIONOS_ORGANIZATION_ID="your-org-id"
export EXECUTIONOS_EXTERNAL_SYSTEM="jira"
export EXECUTIONOS_API_URL="https://api.executionos.com"
export EXECUTIONOS_API_KEY="your-api-key"
export JIRA_API_URL="https://your-domain.atlassian.net"
export JIRA_API_TOKEN="your-jira-token"
export JIRA_EMAIL="your-email@example.com"

# 3. Deploy mirror worker
npm run deploy

# 4. Test replay
npm run test:replay
```

## Architecture

```
Jira System
    ↓ (mirrors state)
ExecutionOS Mirror Worker
    ↓ (applies state)
Jira API (updates issues)
```

## What Gets Deleted

- ❌ Jira webhook handlers (replaced by SSE subscription)
- ❌ Status polling jobs (replaced by state stream)
- ❌ Reconciliation logic (ExecutionOS handles consistency)
- ❌ Retry logic (ExecutionOS guarantees delivery)

## Integration Steps

1. **Deploy Mirror Worker** - See `deploy.sh`
2. **Implement Adapter** - See `adapter.ts`
3. **Delete Workflow Logic** - See `DELETED_FILES.md`
4. **Test Replay** - See `test-replay.ts`

## Files

- `adapter.ts` - Jira adapter implementation
- `deploy.sh` - Deployment script
- `test-replay.ts` - Replay determinism test
- `DELETED_FILES.md` - List of deleted files
