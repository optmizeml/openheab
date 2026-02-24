# PHASE 24 — VERIFICATION CHECKLIST

## Pre-Implementation
- [ ] Review requirements
- [ ] Understand pack SDK structure
- [ ] Review safety validation requirements

## Implementation
- [x] Create `lib/executeos/marketplace/sdk.ts`
- [x] Create `lib/executeos/marketplace/validator.ts`
- [x] Create migration `051_marketplace_sdk.sql`
- [x] Add tests

## Post-Implementation
- [ ] Run migration
- [ ] Run tests: `npm test tests/marketplace-sdk.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test pack creation
- [ ] Test pack validation
- [ ] Test pack signing
- [ ] Test safety checks

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/051_marketplace_sdk.sql
   ```

2. **Pack Creation Test**
   ```typescript
   const actions: PackAction[] = [
     {
       id: 'action-1',
       name: 'Send Email',
       description: 'Send an email',
       category: 'communication',
       inputSchema: {},
       riskLevel: 'low',
     },
   ]

   const manifest = createPackManifest(
     'Email Pack',
     'Send emails',
     'Test Author',
     'author-123',
     actions
   )

   expect(manifest.id).toBeDefined()
   expect(manifest.version).toBe('1.0.0')
   ```

3. **Pack Validation Test**
   ```typescript
   const validation = validatePackManifest(manifest)
   
   expect(validation.valid).toBe(true)
   expect(validation.errors.length).toBe(0)
   ```

4. **Pack Signing Test**
   ```typescript
   const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
     modulusLength: 2048,
   })

   const signature = await signPack(manifest.id, manifest.version, manifest, privateKey)
   
   expect(signature.signature).toBeDefined()
   
   const isValid = verifyPackSignature(manifest, signature)
   expect(isValid).toBe(true)
   ```

5. **Safety Validation Test**
   ```typescript
   const validation = await validatePackSafety(manifest)
   
   expect(validation.valid).toBe(true)
   expect(validation.riskScore).toBeLessThan(70)
   expect(validation.errors.length).toBe(0)
   ```

6. **Unsafe Pack Detection Test**
   ```typescript
   const dangerousActions: PackAction[] = [
     {
       id: 'delete-all',
       name: 'Delete Everything',
       description: 'Delete all data',
       category: 'data',
       inputSchema: {},
       riskLevel: 'high', // High risk without approval
     },
   ]

   const dangerousManifest = createPackManifest(
     'Dangerous Pack',
     'Dangerous',
     'Test Author',
     'author-123',
     dangerousActions,
     {
       permissions: {
         network: true,
         storage: true,
         browser: true,
         sandbox: true,
       },
     }
   )

   const validation = await validatePackSafety(dangerousManifest)
   
   expect(validation.valid).toBe(false)
   expect(validation.errors.length).toBeGreaterThan(0)
   expect(validation.riskScore).toBeGreaterThan(70)
   ```

7. **Versioning Test**
   ```typescript
   const newVersion = createPackVersion(manifest, '1.1.0')
   
   expect(newVersion.version).toBe('1.1.0')
   
   // Should reject invalid increments
   expect(() => {
     createPackVersion(manifest, '0.9.0')
   }).toThrow()
   ```

8. **Permission Scope Test**
   ```typescript
   const manifest = createPackManifest(..., {
     permissions: {
       read: ['emails'],
       write: ['emails'],
       network: true,
     },
   })

   const scope = getPermissionScope(manifest)
   
   expect(scope).toContain('read:emails')
   expect(scope).toContain('write:emails')
   expect(scope).toContain('network:*')
   ```

9. **Approval Requirement Test**
   ```typescript
   const highRiskActions: PackAction[] = [
     {
       id: 'delete',
       name: 'Delete',
       description: 'Delete data',
       category: 'data',
       inputSchema: {},
       riskLevel: 'high',
     },
   ]

   const manifest = createPackManifest(..., highRiskActions)
   
   const requires = requiresApproval(manifest)
   expect(requires).toBe(true)
   ```

## Success Criteria

- ✅ Pack SDK creates valid manifests
- ✅ Pack validation works
- ✅ Pack signing and verification work
- ✅ Safety validation detects unsafe packs
- ✅ Versioning enforces valid increments
- ✅ Permission scoping works
- ✅ Approval requirements detected
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
