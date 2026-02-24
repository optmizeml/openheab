-- DomainHealth for circuit breaker
CREATE TABLE "DomainHealth" (
    "id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "last24hSuccessRate" DOUBLE PRECISION,
    "lastFailureReason" TEXT,
    "isDegraded" BOOLEAN NOT NULL DEFAULT false,
    "degradedUntil" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DomainHealth_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DomainHealth_domain_key" ON "DomainHealth"("domain");
CREATE INDEX "DomainHealth_domain_idx" ON "DomainHealth"("domain");
CREATE INDEX "DomainHealth_isDegraded_idx" ON "DomainHealth"("isDegraded");
