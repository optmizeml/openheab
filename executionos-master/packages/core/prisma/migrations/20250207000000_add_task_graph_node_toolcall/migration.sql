-- Phase 1: Task Graph, Node, ToolCall, Playbooks, SecretRef, RunMetric
-- ExecutionOS Universal Execution Platform

-- TaskGraph
CREATE TABLE "TaskGraph" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "graphJson" JSONB NOT NULL,
    "compiledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TaskGraph_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TaskGraph_taskId_version_key" ON "TaskGraph"("taskId", "version");
CREATE INDEX "TaskGraph_taskId_idx" ON "TaskGraph"("taskId");

ALTER TABLE "TaskGraph" ADD CONSTRAINT "TaskGraph_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- TaskRun.taskGraphId
ALTER TABLE "TaskRun" ADD COLUMN IF NOT EXISTS "taskGraphId" TEXT;
CREATE INDEX IF NOT EXISTS "TaskRun_taskGraphId_idx" ON "TaskRun"("taskGraphId");
ALTER TABLE "TaskRun" ADD CONSTRAINT "TaskRun_taskGraphId_fkey" FOREIGN KEY ("taskGraphId") REFERENCES "TaskGraph"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Node
CREATE TABLE "Node" (
    "id" TEXT NOT NULL,
    "taskRunId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "orderIndex" INTEGER,
    "dependsOn" JSONB,
    "inputParams" JSONB,
    "outputParams" JSONB,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "errorCode" TEXT,
    "outputSummary" TEXT,
    "idempotencyKey" TEXT,

    CONSTRAINT "Node_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Node_idempotencyKey_key" ON "Node"("idempotencyKey") WHERE "idempotencyKey" IS NOT NULL;
CREATE INDEX "Node_taskRunId_idx" ON "Node"("taskRunId");
CREATE INDEX "Node_taskRunId_status_idx" ON "Node"("taskRunId", "status");
CREATE INDEX "Node_taskRunId_nodeId_idx" ON "Node"("taskRunId", "nodeId");

ALTER TABLE "Node" ADD CONSTRAINT "Node_taskRunId_fkey" FOREIGN KEY ("taskRunId") REFERENCES "TaskRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ToolCall
CREATE TABLE "ToolCall" (
    "id" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "inputRedactedJson" JSONB,
    "outputRedactedJson" JSONB,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "ToolCall_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ToolCall_nodeId_idx" ON "ToolCall"("nodeId");
ALTER TABLE "ToolCall" ADD CONSTRAINT "ToolCall_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Evidence: add nodeId, make stepId nullable if not already
ALTER TABLE "Evidence" ADD COLUMN IF NOT EXISTS "nodeId" TEXT;
ALTER TABLE "Evidence" ALTER COLUMN "stepId" DROP NOT NULL;
CREATE INDEX IF NOT EXISTS "Evidence_nodeId_idx" ON "Evidence"("nodeId");
ALTER TABLE "Evidence" ADD CONSTRAINT "Evidence_nodeId_fkey" FOREIGN KEY ("nodeId") REFERENCES "Node"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ApprovalRequest: add nodeId
ALTER TABLE "ApprovalRequest" ADD COLUMN IF NOT EXISTS "nodeId" TEXT;

-- SitePlaybook
CREATE TABLE "SitePlaybook" (
    "id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "goalType" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "playbookJson" JSONB NOT NULL,
    "successRate" DOUBLE PRECISION,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SitePlaybook_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SitePlaybook_domain_goalType_version_key" ON "SitePlaybook"("domain", "goalType", "version");
CREATE INDEX "SitePlaybook_domain_goalType_idx" ON "SitePlaybook"("domain", "goalType");

-- PlaybookRun
CREATE TABLE "PlaybookRun" (
    "id" TEXT NOT NULL,
    "taskRunId" TEXT NOT NULL,
    "playbookId" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "notes" TEXT,

    CONSTRAINT "PlaybookRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PlaybookRun_taskRunId_idx" ON "PlaybookRun"("taskRunId");
CREATE INDEX "PlaybookRun_playbookId_idx" ON "PlaybookRun"("playbookId");
ALTER TABLE "PlaybookRun" ADD CONSTRAINT "PlaybookRun_playbookId_fkey" FOREIGN KEY ("playbookId") REFERENCES "SitePlaybook"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- SecretRef
CREATE TABLE "SecretRef" (
    "id" TEXT NOT NULL,
    "ownerType" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "keyName" TEXT NOT NULL,
    "encryptedBlobRef" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecretRef_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SecretRef_ownerType_ownerId_keyName_key" ON "SecretRef"("ownerType", "ownerId", "keyName");
CREATE INDEX "SecretRef_ownerType_ownerId_idx" ON "SecretRef"("ownerType", "ownerId");

-- RunMetric
CREATE TABLE "RunMetric" (
    "id" TEXT NOT NULL,
    "taskRunId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "valueNumber" DOUBLE PRECISION,
    "valueText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RunMetric_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RunMetric_taskRunId_idx" ON "RunMetric"("taskRunId");
CREATE INDEX "RunMetric_taskRunId_key_idx" ON "RunMetric"("taskRunId", "key");
