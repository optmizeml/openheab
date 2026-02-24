-- Add idempotencyKey to ToolCall for safe rerun: same node+tool+key => reuse completed output
ALTER TABLE "ToolCall" ADD COLUMN "idempotencyKey" TEXT;

CREATE INDEX "ToolCall_nodeId_toolName_idempotencyKey_idx" ON "ToolCall"("nodeId", "toolName", "idempotencyKey");
