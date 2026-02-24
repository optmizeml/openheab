# Connector Marketplace

## Overview

Unified connector abstraction layer that enables "no limits" execution through:
1. Native connectors (OAuth, API Key)
2. Browser connector (universal fallback)
3. Action mapping (standardized tasks across systems)
4. Proof & compliance (approvals and audit trail)

## Architecture

### Connector Types

1. **OAuth Connector** (`lib/connectors/oauth-connector.ts`)
   - Google (Gmail, Calendar, Drive, Docs, Sheets)
   - Slack
   - Notion
   - Discord

2. **API Key Connector** (`lib/connectors/api-key-connector.ts`)
   - HubSpot
   - Pipedrive
   - Salesforce
   - Jira
   - Asana

3. **Browser Connector** (`lib/connectors/browser-connector.ts`)
   - Universal fallback for any web application
   - Playwright-based automation
   - Session storage per user
   - Screenshot proof at each step
   - CAPTCHA/2FA detection

### Connector Interface

```typescript
interface Connector {
  connect(userId: string, config?: any): Promise<{ success: boolean; error?: string }>
  healthCheck(userId: string): Promise<{ healthy: boolean; error?: string }>
  listCapabilities(): ConnectorCapability[]
  runAction(userId: string, action: string, payload: any, options?: { requireApproval?: boolean }): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }>
  getProof(actionId: string): Promise<ConnectorProof | null>
  disconnect(userId: string): Promise<{ success: boolean; error?: string }>
}
```

## Connector Registry

**File**: `lib/connectors/registry.ts`

Central registry that:
- Registers all connectors
- Finds connector for action (native first, browser fallback)
- Manages connector lifecycle

**Usage**:
```typescript
import { connectorRegistry } from '@/lib/connectors'

// Find connector for action
const { connector, isFallback } = await connectorRegistry.findConnectorForAction('create_contact', userId)

// Execute action
const result = await connector.runAction(userId, 'create_contact', payload)
```

## Action Map

**File**: `lib/executeos/action-map.ts`

Standardizes common tasks across systems:

### CRM Actions
- `create_contact`
- `update_contact`
- `create_deal`
- `move_stage`
- `log_activity`

### Project Management Actions
- `create_task`
- `update_task`
- `assign_task`
- `move_status`

### Social Media Actions
- `draft_post`
- `schedule_post`
- `post_now`
- `fetch_metrics`

**Usage**:
```typescript
import { executeAction } from '@/lib/executeos/action-map'

const result = await executeAction('crm', 'create_contact', {
  name: 'John Doe',
  email: 'john@example.com',
}, userId)
```

## Proof & Compliance

**File**: `lib/executeos/proof-compliance.ts`

### Proof Bundle

Every external action produces a proof bundle:
- Action summary
- Timestamps
- External IDs/links
- Screenshots (if browser)
- Approval status

### Compliance Modes

1. **Safe Mode** (default):
   - Conservative rate limits
   - Approval required for all external actions
   - Screenshot proof for browser actions

2. **Power Mode**:
   - Higher automation after trust built
   - Approval only for high-risk actions
   - Faster execution

## Browser Operator 3.0

**Universal Fallback** when:
- No native connector exists
- API permissions are missing
- Platform blocks API usage

**Features**:
- Session storage per user
- Robust selector strategy
- Screenshot proof at each irreversible step
- CAPTCHA/2FA detection → pause + ask user
- Approval gating before submit/post/send
- Idempotency to avoid double submits

**Exposed in chat**:
> "I can do this in your browser. Approve each final step."

## Database Schema

**Migration**: `026_connector_marketplace.sql`

Tables:
- `api_key_connections` - API key storage
- `connector_proofs` - Proof storage
- `connector_status` - Status tracking

**Migration**: `027_proof_compliance.sql`

Tables:
- `action_approvals` - Approval requests
- `proof_bundles` - Complete proof bundles
- `user_compliance` - User compliance settings

## Integration

### In Conversation Handler

```typescript
// When action requires execution
const { connector, isFallback } = await connectorRegistry.findConnectorForAction(action, userId)

if (isFallback) {
  // Show message: "I can do this in your browser. Approve each final step."
}

const result = await connector.runAction(userId, action, payload, { requireApproval: true })
```

### In Router/Planner

Router can now suggest browser fallback when:
- Native connector not available
- User doesn't have integration connected
- Task requires web interaction

## Status

✅ **Phase 1 Complete**: Connector Marketplace Layer
- OAuth connectors
- API key connectors
- Browser connector
- Registry system

✅ **Phase 2 Complete**: Browser Operator 3.0
- Universal fallback
- Session management
- Screenshot proof
- CAPTCHA/2FA detection

✅ **Phase 4 Complete**: Action Map
- CRM actions
- PM actions
- Social actions
- Connector resolution

✅ **Phase 5 Complete**: Proof & Compliance
- Proof bundles
- Approval system
- Compliance modes

---

**Next**: Phase 3 (Web Search) and Phase 6 (Tests)
