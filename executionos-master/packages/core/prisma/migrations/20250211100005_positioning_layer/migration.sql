-- PrimaryMode: track user's primary use mode
CREATE TABLE "PrimaryMode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'money_guardian',
    "selectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PrimaryMode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PrimaryMode_userId_key" ON "PrimaryMode"("userId");
CREATE INDEX "PrimaryMode_userId_idx" ON "PrimaryMode"("userId");
CREATE INDEX "PrimaryMode_mode_idx" ON "PrimaryMode"("mode");
