-- UserOnboarding: track onboarding completion
CREATE TABLE "UserOnboarding" (
    "userId" TEXT NOT NULL,
    "completed" BOOLEAN NOT NULL DEFAULT false,
    "firstResponsibilityCreatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserOnboarding_pkey" PRIMARY KEY ("userId")
);

-- UserNotification: in-app notifications
CREATE TABLE "UserNotification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserNotification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "UserNotification_userId_idx" ON "UserNotification"("userId");
CREATE INDEX "UserNotification_readAt_idx" ON "UserNotification"("readAt");
CREATE INDEX "UserNotification_createdAt_idx" ON "UserNotification"("createdAt");

-- ActivationMetric: track first value moments
CREATE TABLE "ActivationMetric" (
    "userId" TEXT NOT NULL,
    "firstSuccessAt" TIMESTAMP(3),
    "firstBlockedRecoveryAt" TIMESTAMP(3),
    "firstAutopilotSuccessAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ActivationMetric_pkey" PRIMARY KEY ("userId")
);
