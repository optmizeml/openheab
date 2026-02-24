# PHASE 6 — CONNECTOR FRAMEWORK & RELIABILITY

## Overview

Phase 6 implements a robust connector framework with health monitoring, token management, multi-account support, capability contracts, and enhanced proof bundles. This foundation enables reliable, production-ready connectors that can handle real-world edge cases.

**Key Principle**: Connectors must be reliable, self-healing, and provide comprehensive proof of all actions.

## Architecture

### Core Components

1. **Connector Health Monitoring**: Automatic health checks and auto-repair
2. **Token Management**: Token rotation, refresh failure handling, revoked scope detection
3. **Multi-Account Support**: Multiple accounts per connector (e.g., multiple Gmail accounts)
4. **Capability Contracts**: Dry-run previews before execution
5. **Enhanced Proof Bundles**: Comprehensive proof with verifiable anchors and audit trails

## Key Features

### 1. Connector Health Monitoring

**File**: `lib/connectors/connector-health.ts`

**Features**:
- Automatic health checks
- Error diagnosis (token expired, revoked, rate limit, etc.)
- Auto-repair for common issues
- Health metrics tracking
- Periodic health check scheduling

**Error Codes**:
- `TOKEN_EXPIRED`: Token expired, can auto-repair
- `TOKEN_REVOKED`: Token revoked, requires reauth
- `RATE_LIMIT`: Rate limit hit, can retry with backoff
- `INVALID_CREDENTIALS`: Invalid credentials, requires reauth
- `NETWORK_ERROR`: Network issue, can retry
- `PERMISSION_DENIED`: Permission denied, requires reauth
- `SCOPE_MISSING`: Missing required scope, requires reauth

**Auto-Repair**:
- Token expired → Refresh token automatically
- Rate limit → Wait and retry with backoff
- Network error → Reconnect automatically

### 2. Token Management

**File**: `lib/connectors/token-management.ts`

**Features**:
- OAuth token refresh (Google, Slack, Notion)
- Token expiration detection
- Revoked scope detection
- Required scope validation
- Automatic token refresh on expiration

**Supported Providers**:
- Google (OAuth 2.0)
- Slack (OAuth 2.0)
- Notion (Integration tokens)

**Token Refresh Flow**:
1. Detect token expiration
2. Use refresh token to get new access token
3. Update token in database
4. Retry failed action

### 3. Multi-Account Support

**File**: `lib/connectors/multi-account.ts`

**Features**:
- Multiple accounts per connector
- Default account selection
- Account management (add, remove, set default)
- Account-specific execution

**Use Cases**:
- Multiple Gmail accounts
- Multiple Slack workspaces
- Multiple Google Drive accounts
- Personal vs work accounts

**Database**: `connector_accounts` table

### 4. Capability Contracts & Dry-Run Previews

**File**: `lib/connectors/capability-contracts.ts`

**Features**:
- Capability contract definition
- Input validation against schema
- Dry-run preview generation
- Risk assessment
- Expected output generation
- Preview vs result comparison

**Dry-Run Preview Includes**:
- Action and payload preview
- Risk assessment with reasons
- Expected output
- Proof preview
- Requires approval flag

**Benefits**:
- See what will happen before execution
- Catch errors early
- Understand risks
- Compare expected vs actual results

### 5. Enhanced Proof Bundles

**File**: `lib/connectors/proof-bundles.ts`

**Features**:
- Comprehensive proof bundles
- Verifiable anchors (ID, link, hash, timestamp, screenshot)
- Audit trail of all events
- Dry-run comparison
- Health check information
- Token refresh tracking
- Rate limit information
- Proof bundle integrity verification

**Verifiable Anchors**:
- Action ID
- External System ID
- External Resource Link
- Screenshot Hash
- Payload Hash
- Result Hash
- Timestamp
- Connector ID
- Account ID (if multi-account)

**Audit Trail**:
- Health check events
- Token refresh events
- Action execution events
- Error events

## Integration

### Health Check Integration

```typescript
import { performConnectorHealthCheck } from '@/lib/connectors/connector-health'

// Perform health check
const healthCheck = await performConnectorHealthCheck(connector, userId)

if (!healthCheck.healthy) {
  // Handle unhealthy connector
  if (healthCheck.autoRepaired) {
    console.log('Connector auto-repaired:', healthCheck.repairAction)
  } else {
    console.error('Connector needs manual intervention:', healthCheck.error)
  }
}
```

### Token Management Integration

```typescript
import { refreshOAuthToken, isTokenExpired } from '@/lib/connectors/token-management'

// Check if token expired
if (isTokenExpired(expiresAt)) {
  // Refresh token
  const refreshResult = await refreshOAuthToken(userId, connectorId, provider)
  
  if (refreshResult.requiresReauth) {
    // Redirect to OAuth flow
  }
}
```

### Multi-Account Integration

```typescript
import { getAccountForAction, addConnectorAccount } from '@/lib/connectors/multi-account'

// Add account
await addConnectorAccount(userId, connectorId, 'Work Account', 'work@example.com')

// Get account for action
const account = await getAccountForAction(userId, connectorId, accountId)
```

### Dry-Run Preview Integration

```typescript
import { generateDryRunPreview } from '@/lib/connectors/capability-contracts'

// Generate preview
const preview = await generateDryRunPreview(capability, input, connectorId)

// Show preview to user
console.log('Action:', preview.preview.action)
console.log('Risk:', preview.preview.riskAssessment.level)
console.log('Requires Approval:', preview.preview.requiresApproval)
```

### Enhanced Proof Bundle Integration

```typescript
import { generateEnhancedProofBundle, verifyProofBundleIntegrity } from '@/lib/connectors/proof-bundles'

// Generate enhanced proof
const enhanced = generateEnhancedProofBundle(proof, {
  connectorId: 'gmail',
  connectorType: 'oauth',
  accountId: 'account-1',
  accountName: 'Work Account',
  dryRunPreview: preview,
  healthCheck: healthCheck,
})

// Verify integrity
const verification = verifyProofBundleIntegrity(enhanced)
if (!verification.valid) {
  console.error('Proof bundle invalid:', verification.issues)
}
```

## Database Schema

### connector_health_checks
- `id`: UUID (primary key)
- `connector_id`: Text
- `user_id`: UUID (foreign key)
- `healthy`: Boolean
- `status`: Text (connected/disconnected/error/expired)
- `error`: Text
- `error_code`: Text (ConnectorErrorCode)
- `auto_repaired`: Boolean
- `repair_action`: Text
- `response_time_ms`: Integer
- `created_at`: Timestamptz

### connector_accounts
- `id`: UUID (primary key)
- `user_id`: UUID (foreign key)
- `connector_id`: Text
- `account_name`: Text
- `account_email`: Text
- `account_id`: Text (external account ID)
- `is_default`: Boolean
- `status`: Text (connected/disconnected/error/expired)
- `metadata`: JSONB
- `created_at`: Timestamptz
- `updated_at`: Timestamptz

### capability_contracts
- `id`: UUID (primary key)
- `capability_id`: Text
- `connector_id`: Text
- `action`: Text
- `input_schema`: JSONB
- `output_schema`: JSONB
- `risk_level`: Text (low/medium/high)
- `requires_approval`: Boolean
- `rate_limit`: JSONB
- `idempotent`: Boolean
- `reversible`: Boolean
- `estimated_duration_ms`: Integer
- `created_at`: Timestamptz
- `updated_at`: Timestamptz

### dry_run_previews
- `id`: UUID (primary key)
- `user_id`: UUID (foreign key)
- `capability_id`: Text
- `connector_id`: Text
- `input`: JSONB
- `preview`: JSONB
- `proof_preview`: JSONB
- `created_at`: Timestamptz

## Example Scenarios

### Scenario 1: Auto-Repair Token Expiration
**Issue**: Connector token expired
**Detection**: Health check detects `TOKEN_EXPIRED` error
**Action**: Auto-refresh token using refresh token
**Result**: ✅ Connector reconnected automatically

### Scenario 2: Multi-Account Gmail
**Use Case**: User has personal and work Gmail accounts
**Setup**: Add both accounts via `addConnectorAccount()`
**Execution**: Select account for action or use default
**Result**: ✅ Actions executed with correct account

### Scenario 3: Dry-Run Preview
**User Request**: "Send email to 100 leads"
**Preview Generated**: Shows action, payload, risk assessment
**User Reviews**: Sees it's high-risk, requires approval
**User Approves**: Action executes with enhanced proof bundle
**Result**: ✅ User understands risks before execution

### Scenario 4: Enhanced Proof Bundle
**Action Executed**: Email sent via Gmail connector
**Proof Generated**: Includes:
- Action ID, timestamp
- External Gmail message ID
- Link to Gmail message
- Payload hash
- Result hash
- Health check info
- Audit trail
**Result**: ✅ Complete verifiable proof

## Performance Targets

- **Health Check**: < 500ms
- **Token Refresh**: < 2s
- **Dry-Run Preview**: < 300ms
- **Proof Bundle Generation**: < 100ms
- **Auto-Repair Success Rate**: > 80%

## Testing

Comprehensive tests cover:
- ✅ Connector health monitoring
- ✅ Token management (refresh, expiration, revoked)
- ✅ Multi-account support (add, remove, set default)
- ✅ Capability contracts and dry-run previews
- ✅ Enhanced proof bundles
- ✅ Proof bundle integrity verification
- ✅ Integration workflows

Run tests:
```bash
npm test tests/connector-framework.test.ts
```

## Future Enhancements

- **More Provider Support**: Extend token refresh to more providers
- **Advanced Auto-Repair**: More sophisticated repair strategies
- **Health Check Scheduling**: Automatic periodic health checks
- **Account Switching UI**: User interface for account management
- **Preview Comparison Dashboard**: Visual comparison of previews vs results
- **Proof Bundle Viewer**: UI for viewing proof bundles

## Status

✅ **COMPLETE** - All requirements met:
- ✅ Connector health monitoring implemented
- ✅ Token management complete
- ✅ Multi-account support added
- ✅ Capability contracts with dry-run previews
- ✅ Enhanced proof bundles implemented
- ✅ Comprehensive tests written
- ✅ Documentation complete

---

*Last Updated: Phase 6 Implementation*
*Version: 1.0*
