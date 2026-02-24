# Baseline Build Output

**Date:** 2026-01-30  
**Command:** `npm run build`  
**Status:** ✅ PASSED (Exit code: 0)

## Summary

Build completed successfully with 94 routes generated. Some expected warnings about dynamic server usage for API routes that use cookies/request.url.

## Build Output

```
✓ Compiled successfully
✓ Generating static pages (94/94)
✓ Finalizing page optimization
✓ Collecting build traces
```

## Route Summary

- **Total Routes:** 94
- **Static Routes (○):** 20
- **Dynamic Routes (λ):** 74
- **Middleware Size:** 154 kB
- **First Load JS (shared):** 81.9 kB

## Warnings (Expected)

The following warnings are expected for API routes that use dynamic server features:

1. **Slack auth routes** - Uses `cookies` (dynamic)
2. **Google auth routes** - Uses `request.url` (dynamic)
3. **Debug bundle route** - Uses `request.url` (dynamic)
4. **Extension status route** - Uses `cookies` (dynamic)
5. **System status route** - Uses `cookies` (dynamic)

These are all API routes that legitimately need dynamic server features. They are correctly marked as dynamic (λ) in the build output.

## Key Routes

### Frontend Pages
- `/` - Landing page
- `/demo` - Demo chat interface
- `/app` - Main app interface
- `/onboarding` - User onboarding
- `/goals` - Goals management
- `/settings` - User settings

### API Routes
- `/api/demo/conversation` - Demo conversation handler
- `/api/goals/*` - Goals management (23 routes)
- `/api/auth/*` - Authentication (Google, Slack)
- `/api/execution/*` - Execution engine
- `/api/memory/*` - Memory system
- `/api/stripe/*` - Billing integration

## Build Artifacts

- **Output Directory:** `.next/`
- **Build Time:** ~30 seconds
- **Bundle Sizes:** Within acceptable limits

## Next Steps

1. Fix any TypeScript errors (see BASELINE_TYPECHECK.md)
2. Address test failures (see BASELINE_TESTS.md)
3. Review route optimization opportunities
