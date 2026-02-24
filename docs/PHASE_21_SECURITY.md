# PHASE 21 — SECRETS VAULT + PERMISSION POLICY ENGINE

## Overview

Encrypted secrets vault and permission policy engine for secure credential management and access control.

## Features

### Secrets Vault
- **Encrypted Storage**: All secrets encrypted at rest using AES-256-CBC
- **Never Returned to Client**: Secrets only decrypted server-side
- **Metadata Only**: List operations return metadata only, no values
- **Audit Logging**: All secret operations logged with tamper-evident hashes

### Permission Policy Engine
- **Role-Based Access Control**: Assign roles to users
- **Action-Level Permissions**: Granular permissions per action/resource
- **Policy Evaluation**: Evaluate policies with conditions
- **Permission Checking**: Check if user can perform action

### Audit Logging
- **Tamper-Evident Hashes**: Each event has SHA256 hash
- **Hash Chains**: Events linked via hash chains
- **Integrity Verification**: Verify entire audit log chain

## Files

- `lib/executeos/security/vault.ts` - Secrets vault
- `lib/executeos/security/policy-engine.ts` - Permission policy engine
- `supabase/migrations/048_secrets_vault_policies.sql` - Database schema

## Secrets Vault

### Store Secret
```typescript
const secret = await storeSecret(
  userId,
  'api_key',
  'secret-value',
  'api_key',
  {
    description: 'API key for service',
    tags: ['production', 'external'],
  }
)
```

### Get Secret (Server-Side Only)
```typescript
// Only decrypted server-side, never sent to client
const value = await getSecret(secretId, userId)
```

### List Secrets (Metadata Only)
```typescript
// Returns metadata only, no values
const secrets = await listSecrets(userId)
// secrets[0].value is undefined
```

## Permission Policy Engine

### Check Permission
```typescript
const result = await checkPermission(
  userId,
  'execute',
  'execution',
  { runId: 'run-123' }
)

if (result.allowed) {
  // Proceed with action
} else {
  // Block action: result.reason
}
```

### Grant Permission
```typescript
await grantPermission(
  userId,
  'execute',
  'execution',
  {
    conditions: { maxSteps: 10 },
  }
)
```

### Assign Role
```typescript
await assignRole(userId, 'admin')
```

### Create Policy
```typescript
const policy = await createPolicy(
  'Execution Policy',
  [
    {
      action: 'execute',
      resource: 'execution',
      effect: 'allow',
      conditions: { riskLevel: 'low' },
    },
  ]
)
```

## Database Schema

### `secrets_vault`
- `id`: Secret ID
- `user_id`: User who owns secret
- `name`: Secret name
- `value`: Encrypted value
- `type`: api_key, password, token, credential, other
- `description`: Optional description
- `tags`: JSONB tags
- `created_at`: Creation time
- `updated_at`: Last update time
- `last_accessed_at`: Last access time

### `audit_logs`
- `id`: Log ID
- `user_id`: User who performed action
- `action`: Action name
- `metadata`: JSONB action metadata
- `hash`: SHA256 hash of event
- `previous_hash`: Hash of previous event
- `chain_hash`: Hash of entire chain
- `created_at`: Event timestamp

### `user_permissions`
- `id`: Permission ID
- `user_id`: User
- `role`: Optional role
- `action`: Permission action
- `resource`: Permission resource
- `conditions`: JSONB conditions
- `granted`: Whether permission is granted

### `user_roles`
- `id`: Assignment ID
- `user_id`: User
- `role`: Role name
- `assigned_at`: Assignment time

### `role_policies`
- `id`: Policy ID
- `role`: Role name
- `rules`: JSONB array of PolicyRule

### `policies`
- `id`: Policy ID
- `name`: Policy name
- `description`: Policy description
- `rules`: JSONB array of PolicyRule

## Security

### Encryption
- **Algorithm**: AES-256-CBC
- **Key Derivation**: From master key + user ID
- **IV**: Random IV per encryption
- **Storage**: Encrypted value stored in database

### Audit Logging
- **Hash Algorithm**: SHA256
- **Hash Chain**: Each event linked to previous
- **Tamper Detection**: Verify hashes to detect tampering
- **Integrity Check**: Verify entire chain

## Dev Verification Checklist

- [ ] Run migration: `048_secrets_vault_policies.sql`
- [ ] Set `SECRETS_MASTER_KEY` environment variable
- [ ] Test secret storage and retrieval
- [ ] Verify secrets never returned to client
- [ ] Test permission checking
- [ ] Test role-based permissions
- [ ] Test audit log integrity
- [ ] Run tests: `npm test tests/secrets-vault-policy.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/secrets-vault-policy.test.ts
```

## Production Considerations

- **Key Management**: Use proper key management service (AWS KMS, HashiCorp Vault, etc.)
- **Key Rotation**: Implement key rotation strategy
- **Access Logging**: Log all secret access attempts
- **Rate Limiting**: Limit secret access rate
- **Secret Rotation**: Support secret rotation
- **Backup**: Encrypted backups of secrets
