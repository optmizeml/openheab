-- RunInsight: telemetry for operational intelligence
CREATE TABLE "RunInsight" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "responsibilityId" TEXT,
    "domain" TEXT,
    "goalType" TEXT,
    "result" TEXT NOT NULL,
    "blockedReason" TEXT,
    "verifyStrategyCount" INTEGER NOT NULL DEFAULT 0,
    "repairAttempts" INTEGER NOT NULL DEFAULT 0,
    "fallbackUsed" BOOLEAN NOT NULL DEFAULT false,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RunInsight_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RunInsight_taskId_idx" ON "RunInsight"("taskId");
CREATE INDEX "RunInsight_runId_idx" ON "RunInsight"("runId");
CREATE INDEX "RunInsight_responsibilityId_idx" ON "RunInsight"("responsibilityId");
CREATE INDEX "RunInsight_domain_idx" ON "RunInsight"("domain");
CREATE INDEX "RunInsight_createdAt_idx" ON "RunInsight"("createdAt");

-- DomainReliability: aggregated reliability metrics per domain
CREATE TABLE "DomainReliability" (
    "domain" TEXT NOT NULL,
    "successRate24h" DOUBLE PRECISION,
    "blockRate24h" DOUBLE PRECISION,
    "captchaRate24h" DOUBLE PRECISION,
    "repairRate24h" DOUBLE PRECISION,
    "avgDurationMs" INTEGER,
    "reliabilityTier" TEXT NOT NULL DEFAULT 'good',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DomainReliability_pkey" PRIMARY KEY ("domain")
);

CREATE INDEX "DomainReliability_reliabilityTier_idx" ON "DomainReliability"("reliabilityTier");
CREATE INDEX "DomainReliability_updatedAt_idx" ON "DomainReliability"("updatedAt");
