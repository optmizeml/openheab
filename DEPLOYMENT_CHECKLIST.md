# Deployment Checklist — FINAL SUPER CURSOR MASTER PROMPT

## Pre-Deployment Steps

### 1. Migrations ✅
- [x] Migrations 070-075 created
- [ ] Run migrations: `supabase migration up` or apply via Supabase dashboard
- [ ] Verify migrations: `npm run verify:migrations`

### 2. Testing ✅
- [x] Unit tests created
- [x] Certification suite created
- [ ] Run certification: `npm run test:certification`
- [ ] Run expanded tests: `npm run test:certification:expanded`
- [ ] Run all tests: `npm run test`

### 3. CI/CD ✅
- [x] Certification workflow configured
- [x] Deployment workflow configured
- [x] Deployment gates configured
- [ ] Verify workflows in GitHub Actions

### 4. Environment Variables
- [ ] Verify `DATABASE_URL` is set
- [ ] Verify `NEXT_PUBLIC_SUPABASE_URL` is set
- [ ] Verify `NEXT_PUBLIC_SUPABASE_ANON_KEY` is set
- [ ] Verify OpenAI API key is set

### 5. Dependencies
- [ ] Install dependencies: `npm ci`
- [ ] Verify `tsx` is installed (for certification script)

---

## Deployment Steps

### Step 1: Run Migrations
```bash
# Option 1: Via Supabase CLI
supabase migration up

# Option 2: Via Supabase Dashboard
# Apply migrations 070-075 manually in Supabase dashboard
```

### Step 2: Verify Migrations
```bash
npm run verify:migrations
```

Expected output:
```
✅ Schema validation PASSED
✅ All migrations verified successfully
```

### Step 3: Run Certification Suite
```bash
npm run test:certification
```

Expected output:
```
✅ Certification PASSED - Deployment approved
```

### Step 4: Push to Main
```bash
git add .
git commit -m "Complete FINAL SUPER CURSOR MASTER PROMPT - All 14 phases"
git push origin main
```

### Step 5: Monitor CI/CD
- Check GitHub Actions for certification workflow
- Verify certification passes
- Verify deployment workflow runs
- Check deployment gates

---

## Post-Deployment Verification

### 1. Health Check
- [ ] Verify app is running: `curl http://localhost:3000/api/healthz`
- [ ] Verify database connection
- [ ] Verify API endpoints respond

### 2. Feature Verification
- [ ] Test Human Fallibility Guard (send contradictory messages)
- [ ] Test Risk Intelligence (try high-risk action)
- [ ] Test Confidence Dial (change setting)
- [ ] Test Memory Correction (say "Forget that")
- [ ] Test Onboarding (new user flow)
- [ ] Test Explainability (check drawer)
- [ ] Test Undo/Mitigation (execute action, try undo)

### 3. Monitoring
- [ ] Monitor certification results in CI/CD
- [ ] Check for errors in logs
- [ ] Verify performance metrics
- [ ] Monitor user feedback

---

## Rollback Plan

If deployment fails:
1. Check certification results in GitHub Actions
2. Review blockers in `certification-results.json`
3. Fix failing tests
4. Re-run certification
5. Re-deploy

---

## Success Criteria

✅ All migrations applied
✅ Certification suite passes (≥90% score)
✅ Critical safety tests pass (≥95% accuracy)
✅ No deployment blockers
✅ All UI components functional
✅ End-to-end tests pass

---

*Last Updated: After Phase 13-14 Completion*
*Status: Ready for deployment*
