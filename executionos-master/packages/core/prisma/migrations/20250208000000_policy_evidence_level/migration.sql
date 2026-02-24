-- AlterTable
ALTER TABLE "PolicyProfile" ADD COLUMN "evidenceLevel" TEXT NOT NULL DEFAULT 'standard';

-- CreateTable
CREATE TABLE "EvidenceAccessLog" (
    "id" TEXT NOT NULL,
    "evidenceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taskId" TEXT,
    "accessedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "userAgent" TEXT,
    "action" TEXT NOT NULL,

    CONSTRAINT "EvidenceAccessLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EvidenceAccessLog_evidenceId_idx" ON "EvidenceAccessLog"("evidenceId");

-- CreateIndex
CREATE INDEX "EvidenceAccessLog_userId_idx" ON "EvidenceAccessLog"("userId");

-- CreateIndex
CREATE INDEX "EvidenceAccessLog_accessedAt_idx" ON "EvidenceAccessLog"("accessedAt");
