# Incident Playbook

**Verified steps and commands.** Use for production incidents and rollbacks.

## Emergency Contacts

- **On-Call Engineer**: [Contact Info]
- **Stripe Support**: support@stripe.com
- **Supabase Support**: support@supabase.io
- **Vercel Support**: support@vercel.com

## Rollback Procedure (< 5 minutes)

### Step 1: Identify Issue
- Check Vercel deployment logs
- Check Sentry for errors
- Check Supabase logs
- Check Stripe webhook logs

### Step 2: Quick Rollback (verified)
```bash
# Revert to previous deployment via Vercel CLI
vercel rollback

# Or in Vercel Dashboard: Deployments → ... on previous → "Promote to Production"
```

### Step 3: Verify Rollback
```bash
curl -s -o /dev/null -w "%{http_code}" https://YOUR_DOMAIN/api/healthz
# Expect 200. Then test auth and one critical flow.
```

## Kill Switch

**API:** `POST/GET /api/admin/kill-switch` — protected by `Authorization: Bearer <KILL_SWITCH_SECRET>` (env `KILL_SWITCH_SECRET`).  
**UI:** `/dev/incidents` — incident dashboard; use admin/operator UI for kill switch toggle where wired.

### Activate (verified)
```bash
curl -X POST https://YOUR_DOMAIN/api/admin/kill-switch \
  -H "Authorization: Bearer $KILL_SWITCH_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"enabled": true, "reason": "Incident REF-XXX"}'
```

### Verify active
- Execution Governor reads `system_settings.kill_switch_enabled`; no new EXECUTE runs start. Target: effective in **<60s**.
- UI shows "Execution temporarily paused"; THINK and PREPARE remain available.

### Kill switch drill (quarterly)
1. Set `KILL_SWITCH_SECRET` in env. Run: `curl -X POST https://YOUR_DOMAIN/api/admin/kill-switch -H "Authorization: Bearer $KILL_SWITCH_SECRET" -H "Content-Type: application/json" -d '{"enabled": true}'`
2. Confirm new execution attempts are blocked; confirm UI shows paused message and THINK/PREPARE still work.
3. Deactivate with `{"enabled": false}`. Confirm execution works again.

### Deactivate
```bash
curl -X POST https://YOUR_DOMAIN/api/admin/kill-switch \
  -H "Authorization: Bearer $KILL_SWITCH_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"enabled": false}'
```

## Monitoring & logging

- **Sentry** (see `docs/OBSERVABILITY.md`): Client, server, edge. Tag events with request ID, hashed user ID, run ID. Use breadcrumbs for router decisions and execution governor blocks.
- **Structured logs** (where implemented): routing decisions, execution attempts, proof bundle generation, STOP ALL usage. Search logs for `execution`, `proof`, `kill_switch`, `routing`.

## Key Rotation

### Stripe Key Rotation
1. Generate new keys in Stripe dashboard
2. Update `STRIPE_SECRET_KEY` in Vercel
3. Update `STRIPE_WEBHOOK_SECRET` in Vercel
4. Update `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in Vercel
5. Test payment flow
6. Revoke old keys after 24 hours

### Database Credential Rotation
1. Generate new service role key in Supabase
2. Update `SUPABASE_SERVICE_ROLE_KEY` in Vercel
3. Test database operations
4. Revoke old key after verification

### OAuth Key Rotation
1. Generate new OAuth credentials
2. Update redirect URIs
3. Update environment variables
4. Test OAuth flows
5. Revoke old credentials

## Common Incidents

### High Error Rate
1. Check Sentry for error patterns
2. Check database connection pool
3. Check API rate limits
4. Check external service status
5. Activate kill switch if needed

### Payment Processing Failure
1. Check Stripe dashboard for issues
2. Verify webhook delivery
3. Check Stripe API status
4. Review payment logs
5. Contact Stripe support if needed

### Database Connection Issues
1. Check Supabase status page
2. Verify connection string
3. Check connection pool limits
4. Review query performance
5. Scale database if needed

### OAuth Failures
1. Check OAuth provider status
2. Verify redirect URIs
3. Check API keys
4. Review OAuth logs
5. Test OAuth flow manually

## Post-Incident

1. Document incident in incident log
2. Root cause analysis
3. Implement fixes
4. Update playbook if needed
5. Communicate to users if necessary
