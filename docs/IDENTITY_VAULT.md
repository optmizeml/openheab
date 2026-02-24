# Multi-Account Identity Vault

## Overview

The Identity Vault manages multiple user identities (Work, Personal, Client A, etc.) and their connected accounts. Enables ExecuteOS to "act as the user" across different accounts and contexts.

## Concepts

### Identities

An identity represents a user context:
- **Work**: Professional identity
- **Personal**: Personal identity
- **Client A**: Client-specific identity

Each user has:
- One default identity
- Multiple identities for different contexts
- Thread-level identity overrides (optional)

### Connected Accounts

Accounts linked to identities:
- **Gmail**: work@gmail.com, personal@gmail.com
- **Slack**: Work workspace, Personal workspace
- **Notion**: Work workspace, Personal workspace
- **Calendar**: Work calendar, Personal calendar

Each connected account:
- Belongs to one identity
- Has provider-specific credentials (OAuth tokens)
- Tracks connection status (connected, disconnected, error, expired)

## Usage

### Get Default Identity

```typescript
import { getDefaultIdentity } from '@/lib/executeos/identity/vault'

const identity = await getDefaultIdentity(userId)
```

### Create Identity

```typescript
import { createIdentity } from '@/lib/executeos/identity/vault'

const identity = await createIdentity(userId, 'Work', {
  isDefault: true,
  metadata: { company: 'Acme Corp' },
})
```

### Get Connected Account

```typescript
import { getConnectedAccountByProvider } from '@/lib/executeos/identity/vault'

const account = await getConnectedAccountByProvider(identityId, 'gmail')
if (account && account.status === 'connected') {
  // Use account
}
```

### Connect Account (OAuth Flow)

```typescript
import { upsertConnectedAccount, storeAccountToken } from '@/lib/executeos/identity/vault'

// After OAuth callback
const account = await upsertConnectedAccount(
  identityId,
  'gmail',
  'work@gmail.com',
  'user@gmail.com', // external_account_id
  {
    scopes: ['send', 'read'],
    status: 'connected',
  }
)

await storeAccountToken(account.id, accessToken, {
  refreshToken,
  expiresAt,
})
```

## Identity Selection Logic

1. **Default Identity**: Used for all actions unless overridden
2. **Thread Override**: Specific threads can use different identities
3. **Account Per Provider**: Each identity can have one account per provider

## Database Schema

### identities
- `id`: UUID
- `user_id`: UUID (references auth.users)
- `label`: TEXT (e.g., "Work", "Personal")
- `is_default`: BOOLEAN
- `metadata`: JSONB

### connected_accounts
- `id`: UUID
- `identity_id`: UUID (references identities)
- `provider`: TEXT (gmail, slack, etc.)
- `account_label`: TEXT (display name)
- `external_account_id`: TEXT (provider's account ID)
- `status`: TEXT (connected, disconnected, error, expired)
- `scopes`: TEXT[] (OAuth scopes)

### account_tokens
- `id`: UUID
- `connected_account_id`: UUID (references connected_accounts)
- `encrypted_access_token`: TEXT
- `encrypted_refresh_token`: TEXT
- `expires_at`: TIMESTAMPTZ

## Security

- **RLS Policies**: Users can only access their own identities/accounts
- **Token Encryption**: OAuth tokens are encrypted at rest
- **Token Expiration**: Tokens are refreshed automatically
- **Account Isolation**: Accounts are isolated per identity

## Integration Points

- **Router/Planner**: Attaches identity to every plan and action
- **Connectors**: Require connected_account_id (not just provider)
- **Permission Engine**: Permissions are scoped to identities
- **Execution Proofs**: Proofs are linked to identities
