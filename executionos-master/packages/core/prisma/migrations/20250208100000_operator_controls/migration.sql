-- AlterTable
ALTER TABLE "TaskRun" ADD COLUMN "paused" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TaskRun" ADD COLUMN "cancelled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TaskRun" ADD COLUMN "pausedAt" TIMESTAMP(3);
ALTER TABLE "TaskRun" ADD COLUMN "cancelledAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "NodeIntervention" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "taskRunId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NodeIntervention_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NodeIntervention_taskRunId_idx" ON "NodeIntervention"("taskRunId");

-- CreateIndex
CREATE INDEX "NodeIntervention_nodeId_idx" ON "NodeIntervention"("nodeId");

-- AddForeignKey
ALTER TABLE "NodeIntervention" ADD CONSTRAINT "NodeIntervention_taskRunId_fkey" FOREIGN KEY ("taskRunId") REFERENCES "TaskRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
