-- CreateTable
CREATE TABLE "OutcomeRun" (
    "id" TEXT NOT NULL,
    "outcomeId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "result" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OutcomeRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OutcomeRun_outcomeId_idx" ON "OutcomeRun"("outcomeId");

-- CreateIndex
CREATE INDEX "OutcomeRun_userId_idx" ON "OutcomeRun"("userId");

-- CreateIndex
CREATE INDEX "OutcomeRun_createdAt_idx" ON "OutcomeRun"("createdAt");
