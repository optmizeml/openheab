-- CreateTable Responsibility
CREATE TABLE "Responsibility" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "outcomeId" TEXT NOT NULL,
    "intent" TEXT NOT NULL,
    "primaryDomain" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "scheduleType" TEXT NOT NULL DEFAULT 'interval',
    "intervalSec" INTEGER,
    "policyProfileId" TEXT,
    "monitorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Responsibility_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Responsibility_monitorId_key" ON "Responsibility"("monitorId");
CREATE INDEX "Responsibility_userId_idx" ON "Responsibility"("userId");
CREATE INDEX "Responsibility_status_idx" ON "Responsibility"("status");

-- CreateTable ResponsibilityRun
CREATE TABLE "ResponsibilityRun" (
    "id" TEXT NOT NULL,
    "responsibilityId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "result" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "summary" TEXT,
    "proofEvidenceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResponsibilityRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ResponsibilityRun_responsibilityId_idx" ON "ResponsibilityRun"("responsibilityId");
CREATE INDEX "ResponsibilityRun_taskId_idx" ON "ResponsibilityRun"("taskId");
CREATE INDEX "ResponsibilityRun_startedAt_idx" ON "ResponsibilityRun"("startedAt");

ALTER TABLE "ResponsibilityRun" ADD CONSTRAINT "ResponsibilityRun_responsibilityId_fkey" FOREIGN KEY ("responsibilityId") REFERENCES "Responsibility"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable Skill
CREATE TABLE "Skill" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "goalType" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "skillJson" JSONB NOT NULL,
    "successRate" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Skill_domain_goalType_version_key" ON "Skill"("domain", "goalType", "version");
CREATE INDEX "Skill_domain_goalType_idx" ON "Skill"("domain", "goalType");
