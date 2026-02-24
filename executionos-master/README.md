# ExecutionOS Master (Greenfield)

Outcome-first task execution platform per the Cursor Master Prompt. This is a **greenfield monorepo** bootstrap; the existing ExecuteOS app lives in the parent repo.

## Repo layout

- `apps/web` — Next.js (App Router) + NextAuth + task box UI
- `apps/worker` — BullMQ worker for step execution
- `packages/core` — Domain (Prisma schema, Zod plan schema, logger, DB client)

## Quick start

1. **Start Postgres + Redis**
   ```bash
   docker-compose up -d
   ```

2. **Env**
   - Copy `env.example` to `apps/web/.env` and `packages/core/.env` (or root `.env` and symlink).
   - Set `DATABASE_URL`, `REDIS_URL`, `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.

3. **Install and DB**
   ```bash
   pnpm install
   pnpm --filter @executionos/core db:push
   ```

4. **Run**
   ```bash
   pnpm dev
   ```
   Or separately: `pnpm dev:web` (Next.js) and `pnpm dev:worker` (BullMQ worker).

5. **Use**
   - Open http://localhost:3000 → Sign in → **Task box** at `/app`.
   - Submit an intent (e.g. "Book meetings from replies"). A task is created in status `Draft`.
   - View **Recent tasks** at `/app/tasks`.

## Implemented so far

- Monorepo (pnpm workspaces)
- Root configs (tsconfig, eslint, prettier)
- Prisma schema (User, Org, Membership, Task, TaskRun, Step, Evidence, ApprovalRequest, Connection, BrowserProfile, PolicyProfile, BillingAccount, UsageEvent)
- Docker Compose (Postgres 16, Redis 7)
- Next.js app: auth (NextAuth + Google), task box (create task), task list
- BullMQ worker skeleton (queue + stub processor)
- Core: Zod plan schema, logger, Prisma client

## Next (per master prompt)

- Planner (intent → plan JSON with stub/LLM)
- Capability system (Gmail, Calendar, Stripe, Browser)
- Execution engine: enqueue steps to BullMQ, worker runs Playwright/connectors, evidence storage
- Approvals (ApprovalRequest + UI)
- MVP flows: A (Stripe recovery), B (book meetings from replies), C (supplier quotes)
- Billing (credits + usage events)
- Policy/risk scoring

## Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Run web + worker in parallel |
| `pnpm dev:web` | Next.js only |
| `pnpm dev:worker` | Worker only |
| `pnpm build` | Build all packages |
| `pnpm db:push` | Push Prisma schema (from core) |
| `pnpm db:migrate` | Run migrations |
| `pnpm db:studio` | Prisma Studio |
