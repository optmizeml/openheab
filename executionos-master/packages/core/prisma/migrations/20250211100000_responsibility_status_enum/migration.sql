-- ResponsibilityStatus enum: strict state machine (only finalizeRun transitions except user pause/resume)
CREATE TYPE "ResponsibilityStatus" AS ENUM ('active', 'needs_you', 'paused', 'satisfied', 'error');

-- Normalize existing string values then switch column to enum
ALTER TABLE "Responsibility" ALTER COLUMN "status" TYPE "ResponsibilityStatus" USING (
  CASE "status"
    WHEN 'needsYou' THEN 'needs_you'::"ResponsibilityStatus"
    WHEN 'needs-user' THEN 'needs_you'::"ResponsibilityStatus"
    WHEN 'active' THEN 'active'::"ResponsibilityStatus"
    WHEN 'paused' THEN 'paused'::"ResponsibilityStatus"
    WHEN 'needs_you' THEN 'needs_you'::"ResponsibilityStatus"
    WHEN 'satisfied' THEN 'satisfied'::"ResponsibilityStatus"
    WHEN 'error' THEN 'error'::"ResponsibilityStatus"
    ELSE 'error'::"ResponsibilityStatus"
  END
);

ALTER TABLE "Responsibility" ALTER COLUMN "status" SET DEFAULT 'active'::"ResponsibilityStatus";
