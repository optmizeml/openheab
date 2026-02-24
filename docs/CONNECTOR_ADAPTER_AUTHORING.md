# Connector Adapter Authoring Guide

## Overview

This guide explains how to add a new connector and adapter safely.

## Adding a New Connector

### 1. Update Types

Add system name to `ConnectorSystemName` in `lib/execution-connectors/types.ts`:

```typescript
export type ConnectorSystemName =
  | 'jira'
  | 'zendesk'
  | 'slack'
  | 'xero'
  | 'okta'
  | 'google'
  | 'microsoft'
  | 'stripe'
  | 'your-system' // Add here
  | 'custom'
```

### 2. Add OAuth Config (if OAuth)

Update `getOAuthConfig` in `lib/execution-connectors/oauth.ts`:

```typescript
case 'your-system':
  return {
    clientId: process.env.YOUR_SYSTEM_CLIENT_ID || '',
    clientSecret: process.env.YOUR_SYSTEM_CLIENT_SECRET || '',
    scopes: ['required', 'scopes'],
    redirectUri: `${baseUrl}/api/connectors/your-system/callback`,
    authUrl: 'https://provider.com/oauth/authorize',
    tokenUrl: 'https://provider.com/oauth/token',
  }
```

### 3. Create Adapter

Create `lib/execution-connectors/adapters/your-system.ts`:

```typescript
import type { ConnectorClient, CanonicalAdapterAction } from '../types'
import { recordConnectorEvent } from '../events'

export class YourSystemExecutionAdapter implements ConnectorClient {
  systemName = 'your-system' as const

  constructor(
    private connectionId: string,
    private accessToken: string,
    private metadata: Record<string, unknown> = {}
  ) {}

  async executeAction(
    action: CanonicalAdapterAction,
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{
    success: boolean
    externalId?: string
    error?: string
  }> {
    // Check rate limit
    const { checkRateLimit } = await import('../rate-limiter')
    const rateLimit = await checkRateLimit(this.connectionId, 'your-system')
    if (!rateLimit.allowed) {
      return {
        success: false,
        error: `Rate limited. Retry after ${rateLimit.retryAfter || 1} seconds`,
      }
    }

    try {
      switch (action) {
        case 'your_action':
          return await this.yourAction(params, options)
        default:
          return { success: false, error: `Action not supported: ${action}` }
      }
    } catch (error: any) {
      await recordConnectorEvent(this.connectionId, 'action_failed', {
        action,
        error: error.message,
      })
      return { success: false, error: error.message }
    }
  }

  private async yourAction(
    params: Record<string, unknown>,
    options?: {
      executionEventId?: string
      receiptHash?: string
      closureBlock?: string
    }
  ): Promise<{ success: boolean; externalId?: string; error?: string }> {
    // Implement action using official API
    // Include closure block if provided
    // Record event on success
    
    await recordConnectorEvent(this.connectionId, 'action_executed', {
      action: 'your_action',
      executionEventId: options?.executionEventId,
    })

    return { success: true, externalId: 'external-id' }
  }

  async healthCheck(): Promise<{ healthy: boolean; error?: string }> {
    // Perform read-only API call
    // Return health status
    return { healthy: true }
  }
}
```

### 4. Register Adapter

Update `getConnectorClient` in `lib/execution-connectors/registry.ts`:

```typescript
case 'your-system': {
  const { YourSystemExecutionAdapter } = await import('./adapters/your-system')
  return new YourSystemExecutionAdapter(connectionId, secrets.accessToken, connection.metadata as any)
}
```

### 5. Add to Workflow Map

Update `lib/vnel/workflow-execution-map.ts`:

```typescript
'vendor/your-system-action': {
  workflowName: 'vendor/your-system-action',
  externalSystem: 'your-system',
  intendedAction: 'your_intended_action',
  adapterActions: [
    {
      systemName: 'your-system',
      action: 'your_action',
      params: {},
    },
  ],
},
```

### 6. Add to UI

Update `components/connectors/connectors-dashboard.tsx`:
- Add to `CONNECTOR_GROUPS`
- Add to `CONNECTOR_INFO` with name, description, and actions

## Idempotency Requirements

All adapter actions must be idempotent:

1. **Check existing record**: Query `adapter_action_records` by idempotency key
2. **If exists**: Return `skipped_idempotent`
3. **If not exists**: Execute action, record in `adapter_action_records`

Idempotency key format: `authoritative_state_id + action + external_record_id`

## PII Rules

- **Never log secrets**: Access tokens, API keys, refresh tokens
- **Never include PII**: Emails, names, amounts, invoice numbers, card patterns
- **Use closure block**: Include closure block in adapter outputs (if provided)
- **Validate payload**: Use `validateReceiptArtifactNoPII` before publishing

## Delivery Queue Usage

All outbound traffic should go through delivery queue:
- Use `enqueueDelivery` from `@/lib/deliveries/queue`
- Include signed payload
- Respect backoff/retry semantics
- Do NOT use inline loops for retries

## Rate Limiting

Add rate limit config in `lib/execution-connectors/rate-limiter.ts`:

```typescript
const RATE_LIMITS: Record<string, { capacity: number; refillRate: number }> = {
  // ...
  'your-system': { capacity: 100, refillRate: 2 }, // 2 per second
}
```

## Testing

Create tests in `tests/execution-connectors/adapters/your-system.test.ts`:

```typescript
describe('YourSystemAdapter', () => {
  it('should execute action successfully', async () => {
    // Test action execution
  })

  it('should be idempotent', async () => {
    // Test idempotency
  })

  it('should include closure block', async () => {
    // Test closure block inclusion
  })

  it('should reject PII', async () => {
    // Test PII validation
  })
})
```

## Protocol Compliance

- **External routes**: Must return OperationalState-only (protocol-compliant)
- **Internal routes**: May return non-OperationalState (must be allowlisted in protocol lint)
- **Execution policy**: All actions checked against policy gates
- **Guardian mode**: Respect guardian mode restrictions

## Production Checklist

- [ ] OAuth config added
- [ ] Adapter implemented with rate limiting
- [ ] Idempotency checks implemented
- [ ] PII validation added
- [ ] Closure block support added
- [ ] Health check implemented
- [ ] Tests written
- [ ] Added to workflow map
- [ ] Added to UI
- [ ] Documentation updated
