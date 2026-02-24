# Enterprise Onboarding — SSO + Org Management

## OIDC SSO

### Domain Allowlist

Admins can configure email domain allowlist for auto-join:

```sql
INSERT INTO org_domain_allowlist (organization_id, domain)
VALUES ('org-id', 'example.com');
```

Users with `@example.com` emails automatically join the org on OIDC login (Google/Microsoft).

### Enablement

SSO enablement is admin-only. Configure OIDC provider credentials:

- `OIDC_GOOGLE_CLIENT_ID`
- `OIDC_GOOGLE_CLIENT_SECRET`
- `OIDC_MICROSOFT_CLIENT_ID`
- `OIDC_MICROSOFT_CLIENT_SECRET`

## SCIM-Lite User Sync

### Endpoint

`POST /api/org/[id]/admin/users/sync` (INTERNAL_UI, admin only)

### Body

```json
{
  "users": [
    { "email_hash": "sha256_hash_of_email", "role": "operator" },
    { "email_hash": "another_hash", "role": "admin" }
  ]
}
```

### Email Hashing

Hash email with org-specific secret:

```javascript
const hash = createHash('sha256')
  .update(email + orgSecret)
  .digest('hex')
```

**Never store raw emails.** Only hashed identities.

## Roles

### Admin

- Full control: scopes, autopilot, kill switch, exports
- Can sync users
- Can configure domain allowlist

### Operator

- Can execute safe steps
- Can view feed/proofs
- Cannot change settings

### Viewer

- Read-only: feed/proofs only
- Cannot execute
- Cannot change settings

## Auto-Join Flow

1. User logs in via OIDC (Google/Microsoft)
2. System checks `org_domain_allowlist` for email domain
3. If match found, user automatically joins org with `operator` role
4. No org creation prompt; seamless onboarding
