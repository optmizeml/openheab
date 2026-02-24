-- UsageEvent: extend existing model with new fields
ALTER TABLE "UsageEvent" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "UsageEvent" ADD COLUMN IF NOT EXISTS "responsibilityId" TEXT;
ALTER TABLE "UsageEvent" ADD COLUMN IF NOT EXISTS "taskId" TEXT;
ALTER TABLE "UsageEvent" ADD COLUMN IF NOT EXISTS "runId" TEXT;
ALTER TABLE "UsageEvent" ADD COLUMN IF NOT EXISTS "unit" TEXT;
ALTER TABLE "UsageEvent" ADD COLUMN IF NOT EXISTS "metadata" JSONB;

CREATE INDEX IF NOT EXISTS "UsageEvent_userId_idx" ON "UsageEvent"("userId");
CREATE INDEX IF NOT EXISTS "UsageEvent_responsibilityId_idx" ON "UsageEvent"("responsibilityId");
CREATE INDEX IF NOT EXISTS "UsageEvent_taskId_idx" ON "UsageEvent"("taskId");
CREATE INDEX IF NOT EXISTS "UsageEvent_runId_idx" ON "UsageEvent"("runId");

-- OutcomeValue: value generated from outcomes
CREATE TABLE "OutcomeValue" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "responsibilityId" TEXT,
    "taskId" TEXT,
    "type" TEXT NOT NULL,
    "estimatedValue" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OutcomeValue_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "OutcomeValue_userId_idx" ON "OutcomeValue"("userId");
CREATE INDEX "OutcomeValue_responsibilityId_idx" ON "OutcomeValue"("responsibilityId");
CREATE INDEX "OutcomeValue_taskId_idx" ON "OutcomeValue"("taskId");
CREATE INDEX "OutcomeValue_type_idx" ON "OutcomeValue"("type");
CREATE INDEX "OutcomeValue_createdAt_idx" ON "OutcomeValue"("createdAt");

-- Plan: subscription tiers
CREATE TABLE "Plan" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "executionBudget" INTEGER NOT NULL,
    "monitorLimit" INTEGER,
    "maxResponsibilities" INTEGER,
    "maxDomains" INTEGER,
    "priorityTier" TEXT NOT NULL DEFAULT 'standard',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Plan_name_key" ON "Plan"("name");

-- UserPlan: user's current plan assignment
CREATE TABLE "UserPlan" (
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "usageWindowStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usageWindowEnd" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserPlan_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "UserPlan_planId_idx" ON "UserPlan"("planId");
CREATE INDEX "UserPlan_usageWindowEnd_idx" ON "UserPlan"("usageWindowEnd");

ALTER TABLE "UserPlan" ADD CONSTRAINT "UserPlan_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ExecutionCost: cost tracking per run
CREATE TABLE "ExecutionCost" (
    "runId" TEXT NOT NULL,
    "estimatedComputeMs" INTEGER NOT NULL,
    "browserTimeMs" INTEGER NOT NULL,
    "reliabilityPenalty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalCostUnits" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExecutionCost_pkey" PRIMARY KEY ("runId")
);

CREATE INDEX "ExecutionCost_runId_idx" ON "ExecutionCost"("runId");
