# PHASE 24 — MARKETPLACE SDK + VERIFIED PACKS

## Overview

Complete marketplace SDK with pack schema, validation, versioning, signing, permission scoping, automated safety checks, ratings, and abuse reporting.

## Features

### Pack SDK
- **Schema Definition**: Structured pack manifest with actions, permissions, dependencies
- **Validation**: Comprehensive validation of pack structure
- **Versioning**: Semantic versioning with increment validation
- **Signing**: Cryptographic signing for verified packs
- **Permission Scoping**: Granular permission management

### Safety Validation
- **Security Checks**: Automated detection of unsafe behaviors
- **Permission Validation**: Check for excessive or dangerous permissions
- **Risk Assessment**: Calculate risk score (0-100)
- **Malicious Pattern Detection**: Detect obfuscated code, suspicious metadata
- **Abuse Detection**: Flag dangerous actions and patterns

### Marketplace Features
- **Pack Versions**: Version history and management
- **Ratings & Reviews**: User ratings (1-5 stars) and reviews
- **Abuse Reporting**: Report unsafe or malicious packs
- **Installation Tracking**: Track pack installations
- **Verification Status**: Verified vs community packs

## Files

- `lib/executeos/marketplace/sdk.ts` - Pack SDK
- `lib/executeos/marketplace/validator.ts` - Safety validation
- `supabase/migrations/051_marketplace_sdk.sql` - Database schema

## Pack Manifest Schema

```typescript
interface PackManifest {
  id: string
  name: string
  version: string // Semver (e.g., 1.0.0)
  description: string
  author: string
  authorId: string
  category: string
  tags: string[]
  icon?: string
  permissions: PackPermissions
  actions: PackAction[]
  connectors?: string[]
  dependencies?: PackDependency[]
  metadata?: Record<string, any>
}
```

## Pack Permissions

```typescript
interface PackPermissions {
  read?: string[]      // Read access scopes
  write?: string[]     // Write access scopes
  execute?: string[]   // Execute access scopes
  network?: boolean     // Network access
  storage?: boolean    // Storage access
  browser?: boolean     // Browser automation
  sandbox?: boolean     // Code execution
}
```

## Pack Actions

```typescript
interface PackAction {
  id: string
  name: string
  description: string
  category: string
  inputSchema: Record<string, any>
  outputSchema?: Record<string, any>
  riskLevel: 'low' | 'medium' | 'high'
  requiresApproval?: boolean
}
```

## Safety Checks

### Error-Level Issues
- Missing required fields
- High-risk actions without approval requirement
- Suspicious metadata (eval, exec, script)
- Obfuscated code in description

### Warning-Level Issues
- Unrestricted network access
- Storage/browser/sandbox access
- Dangerous action names without high-risk marking
- Excessive permissions
- All permissions enabled

### Risk Score Calculation
- Network access: +20
- Storage access: +15
- Browser access: +25
- Sandbox access: +30
- High-risk without approval: +30
- Dangerous action names: +15
- All permissions: +40
- Suspicious patterns: +40-50

## Pack Signing

Packs can be cryptographically signed for verification:

```typescript
// Sign pack
const signature = await signPack(packId, version, manifest, privateKey)

// Verify signature
const isValid = verifyPackSignature(manifest, signature)
```

## Versioning

Semantic versioning with increment validation:

```typescript
// Create new version
const newVersion = createPackVersion(manifest, '1.1.0')

// Valid increments:
// - Major: 1.0.0 -> 2.0.0
// - Minor: 1.0.0 -> 1.1.0
// - Patch: 1.0.0 -> 1.0.1
```

## Usage

```typescript
// Create pack manifest
const actions: PackAction[] = [
  {
    id: 'send-email',
    name: 'Send Email',
    description: 'Send an email',
    category: 'communication',
    inputSchema: {
      to: { type: 'string', required: true },
      subject: { type: 'string', required: true },
    },
    riskLevel: 'low',
  },
]

const manifest = createPackManifest(
  'Email Pack',
  'Send emails',
  'Test Author',
  'author-123',
  actions,
  {
    category: 'communication',
    tags: ['email'],
    permissions: {
      read: ['emails'],
      network: true,
    },
  }
)

// Validate manifest
const validation = validatePackManifest(manifest)
if (!validation.valid) {
  console.error('Validation errors:', validation.errors)
}

// Validate safety
const safety = await validatePackSafety(manifest)
if (!isPackSafeToPublish(safety)) {
  console.error('Pack is not safe to publish')
  console.log('Recommendations:', getSafetyRecommendations(safety))
}

// Sign pack
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const signature = await signPack(manifest.id, manifest.version, manifest, privateKey)

// Save pack
await savePack(manifest, signature)
```

## Database Schema

### `marketplace_packs` (enhanced)
- `signature`: JSONB pack signature
- `verified`: Boolean verification status
- `verification_status`: pending, verified, rejected, flagged
- `risk_score`: Integer risk score (0-100)
- `validation_errors`: JSONB validation errors
- `validation_warnings`: JSONB validation warnings

### `pack_versions`
- `id`: Version ID
- `pack_id`: Pack reference
- `version`: Version string
- `manifest`: JSONB full manifest
- `signature`: JSONB signature
- `verified`: Boolean
- `published_at`: Publication time
- `deprecated_at`: Deprecation time

### `pack_ratings`
- `id`: Rating ID
- `pack_id`: Pack reference
- `user_id`: User ID
- `rating`: Integer 1-5
- `review`: Text review
- `created_at`: Creation time
- `updated_at`: Update time

### `abuse_reports`
- `id`: Report ID
- `pack_id`: Pack reference
- `reported_by`: User ID
- `reason`: Report reason
- `description`: Report description
- `status`: pending, reviewing, resolved, dismissed
- `reviewed_by`: Reviewer user ID
- `reviewed_at`: Review time
- `resolution`: Resolution text

### `pack_installations`
- `id`: Installation ID
- `pack_id`: Pack reference
- `user_id`: User ID
- `version`: Installed version
- `installed_at`: Installation time
- `uninstalled_at`: Uninstallation time
- `active`: Boolean active status

## Dev Verification Checklist

- [ ] Run migration: `051_marketplace_sdk.sql`
- [ ] Test pack creation
- [ ] Test pack validation
- [ ] Test pack signing
- [ ] Test safety validation
- [ ] Test versioning
- [ ] Test ratings
- [ ] Test abuse reporting
- [ ] Run tests: `npm test tests/marketplace-sdk.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`

## Testing

```bash
npm test tests/marketplace-sdk.test.ts
```
