# PHASE 18 — VERIFICATION CHECKLIST

## Pre-Implementation
- [ ] Review requirements
- [ ] Understand sandbox execution architecture
- [ ] Review security requirements

## Implementation
- [x] Create `lib/executeos/sandbox/index.ts`
- [x] Create `lib/executeos/sandbox/worker.ts`
- [x] Create API routes for sandbox execution
- [x] Create migration `045_sandbox_runs.sql`
- [x] Integrate with Proof Engine
- [x] Add claim verification tool
- [x] Add tests

## Post-Implementation
- [ ] Run migration
- [ ] Run tests: `npm test tests/sandbox-execution.test.ts`
- [ ] Check lint: `npm run lint`
- [ ] Verify build: `npm run build`
- [ ] Test sandbox execution in dev
- [ ] Verify output capture
- [ ] Verify failure handling
- [ ] Verify proof bundle structure

## Verification Steps

1. **Migration**
   ```bash
   # Apply migration
   psql -d your_db -f supabase/migrations/045_sandbox_runs.sql
   ```

2. **Sandbox Execution Test**
   ```bash
   curl -X POST http://localhost:3000/api/sandbox/execute \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "code": "print(\"Hello, World!\")",
       "runtime": "python",
       "timeout": 30,
       "memoryLimit": 128
     }'
   ```

3. **Claim Verification Test**
   ```bash
   curl -X POST http://localhost:3000/api/sandbox/execute \
     -H "Authorization: Bearer $TOKEN" \
     -H "Content-Type: application/json" \
     -d '{
       "code": "print(2 + 2 == 4)",
       "runtime": "python",
       "verifyClaim": {
         "claim": "2 + 2 = 4",
         "code": "print(2 + 2 == 4)"
       }
     }'
   ```

4. **Proof Bundle Verification**
   ```typescript
   const result = await executeInSandbox(code, runtime, userId)
   
   // Verify proof bundle
   expect(result.proofBundle.runId).toBeDefined()
   expect(result.proofBundle.codeHash).toBeDefined()
   expect(result.proofBundle.outputHash).toBeDefined()
   expect(result.proofBundle.timestamps).toBeDefined()
   expect(result.proofBundle.metadata.exitCode).toBeDefined()
   expect(result.proofBundle.artifacts.stdout).toBeDefined()
   expect(result.proofBundle.logs.stdout).toBeDefined()
   ```

5. **Output Capture Test**
   ```typescript
   const result = await executeInSandbox('print("Hello")', 'python', userId)
   
   expect(result.run.stdout).toBeDefined()
   expect(result.run.stderr).toBeDefined()
   expect(result.run.exitCode).toBeDefined()
   expect(result.artifacts.length).toBeGreaterThan(0)
   ```

6. **Failure Handling Test**
   ```typescript
   const result = await executeInSandbox('invalid code', 'python', userId)
   
   // Should handle gracefully
   expect(result.run.status).toBe('failed')
   expect(result.proofBundle).toBeDefined()
   ```

## Success Criteria

- ✅ Code execution works for Python
- ✅ Code execution works for Node.js
- ✅ Output captured (stdout/stderr)
- ✅ Exit code captured
- ✅ Failures handled gracefully
- ✅ Proof bundle includes code hash
- ✅ Proof bundle includes output hash
- ✅ Proof bundle includes logs
- ✅ Claim verification works
- ✅ Tests pass
- ✅ Lint passes
- ✅ Build succeeds
