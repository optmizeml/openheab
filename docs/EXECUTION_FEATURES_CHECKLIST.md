# Execution Features – Do They Fully Work?

**In code: yes.** Execution is implemented and covered by tests. For **your environment**, all features work only when the DB and env are set up as below.

## What “execution features” include

| Feature | Entry point | DB / dependency |
|--------|-------------|------------------|
| Start goal (fixed or custom) | `POST /api/goals/execute` → `executeGoal()` | `goals`, `execution_runs` (with `status`) |
| Run from chat (EXECUTE mode) | Conversation stream → `createGoalFromIntent()` | Same + router/intent |
| Leader lease (single-instance run) | `executeGoalPipeline()` → `tryAcquireOrRenewLease()` | RPC `try_acquire_run_leader_lease` (migration **096**) |
| Pause for auth / resume | `run_waits`, resume API | Table `run_waits` (migration **101**) |
| Rate limiting | Delegation / artifact APIs | Table `rate_limits` (migration **108**) |
| User profile for execution mode | Execution policy | Table `operational_profiles` (migration **105**) |
| Delegation approve/decline | `/api/delegation/intakes/[id]/approve` etc. | Table `delegation_intakes` + cols (migration **109**) |
| Public artifact sharing | Public proof pages | Table `public_artifacts` (migration **106**) |

## Required migrations (all must be applied)

- **092** – `execution_runs.status`
- **096** – `try_acquire_run_leader_lease`
- **098** – `user_preferences` unique on `user_id`
- **101** – `run_waits`
- **105** – `operational_profiles`
- **106** – `public_artifacts`
- **108** – `rate_limits`
- **109** – `delegation_intakes` (approved_at, declined_at, goal_id, run_id, status check)
- **110** – `check_applied_migrations()` (used by `verify:prod-env` to confirm the above)

## Make execution features fully work in your env

1. **Apply migrations** (Supabase):
   - Option A: `supabase db push` (if CLI linked), or  
   - Option B: Run migration **110** via Node: add `DATABASE_URL` to `.env.local`, then:
     ```bash
     npm run migrate:110
     ```
   - Ensure **092, 096, 098, 101, 105, 106, 108, 109** are also applied (e.g. from Dashboard SQL Editor or push).

2. **Verify**:
   ```bash
   npm run verify:prod-env
   ```
   If “Migrations applied in DB” is ✅, the DB has everything execution needs.

3. **Env** (see `env.example` / `ALL_FEATURES_SETUP.md`):
   - Supabase URL + anon + service role key
   - `OPENAI_API_KEY`
   - `NEXT_PUBLIC_APP_URL` (e.g. `http://localhost:3000` for local)

4. **Run the app**:
   ```bash
   npm run dev
   ```

Then:

- **Start a goal:** POST to `/api/goals/execute` or use the app UI.
- **Run from chat:** Use the chat in EXECUTE mode; stream will call `createGoalFromIntent()` when the router selects execution.
- **Resume after auth:** Use the resume flow; it uses `run_waits` and the resume API.
- **Delegation:** Approve/decline use `delegation_intakes`; rate limits use `rate_limits`.

## Quick test

After `verify:prod-env` passes:

```bash
npm run test -- --run tests/executeos/routing-regression.test.ts tests/trust/execution-governor.test.ts tests/delegation/approval-invariants.test.ts
```

All should pass. With migrations and env set, **all execution features fully work** in your environment.
