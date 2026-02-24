# ExecutionOS Master — Repo Tree

```
executionos-master/
├── package.json                 # pnpm workspaces, scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
├── .eslintrc.cjs
├── .prettierrc.json
├── docker-compose.yml           # Postgres 16, Redis 7
├── env.example
├── README.md
├── REPO_TREE.md
│
├── apps/
│   ├── web/                     # Next.js App Router
│   │   ├── package.json
│   │   ├── next.config.js
│   │   ├── tsconfig.json
│   │   ├── next-env.d.ts
│   │   └── src/
│   │       ├── app/
│   │       │   ├── layout.tsx
│   │       │   ├── page.tsx
│   │       │   ├── globals.css
│   │       │   ├── app/
│   │       │   │   ├── page.tsx        # Task box
│   │       │   │   └── tasks/
│   │       │   │       └── page.tsx    # Recent tasks
│   │       │   └── api/
│   │       │       ├── auth/[...nextauth]/route.ts
│   │       │       └── tasks/route.ts  # POST create, GET list
│   │       └── lib/
│   │           └── auth.ts             # NextAuth options
│   │
│   └── worker/                  # BullMQ
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           └── index.ts         # Queue + worker stub
│
└── packages/
    └── core/
        ├── package.json
        ├── tsconfig.json
        ├── prisma/
        │   └── schema.prisma   # User, Org, Task, Step, Evidence, etc.
        └── src/
            ├── index.ts
            ├── logger.ts
            ├── db.ts           # createPrismaClient
            └── planner/
                └── schema.ts   # Zod plan schema
```
