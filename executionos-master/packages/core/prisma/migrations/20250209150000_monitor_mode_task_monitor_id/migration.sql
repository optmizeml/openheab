-- AlterTable Monitor: add mode and status
ALTER TABLE "Monitor" ADD COLUMN "mode" TEXT NOT NULL DEFAULT 'interval';
ALTER TABLE "Monitor" ADD COLUMN "status" TEXT;

-- AlterTable Task: add monitorId
ALTER TABLE "Task" ADD COLUMN "monitorId" TEXT;

-- CreateIndex
CREATE INDEX "Task_monitorId_idx" ON "Task"("monitorId");
CREATE INDEX "Monitor_mode_idx" ON "Monitor"("mode");
