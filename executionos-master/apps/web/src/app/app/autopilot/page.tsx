import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { AutopilotClient } from "./AutopilotClient";
import { computeResponsibilityHealth } from "@executionos/core";

export default async function AutopilotPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [verifiedRuns, needsYou, runningTasks, monitors, proofTasks, unstableDomains, allResponsibilities] = await Promise.all([
    prisma.responsibilityRun.findMany({
      where: { responsibility: { userId: user.id }, verified: true, endedAt: { gte: last24h } },
      orderBy: { endedAt: "desc" },
      take: 20,
      include: { responsibility: { select: { name: true } } },
    }),
    prisma.responsibility.findMany({
      where: { userId: user.id, status: "needs_you" },
      include: { runs: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
    prisma.task.findMany({
      where: { createdById: user.id, status: "Running" },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { id: true, intent: true, status: true, updatedAt: true },
    }),
    prisma.monitor.findMany({
      where: { userId: user.id, enabled: true },
      include: { runs: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
    prisma.task.findMany({
      where: {
        createdById: user.id,
        status: { in: ["Completed"] },
        runs: { some: { result: "success", endedAt: { not: null } } },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { id: true, intent: true, status: true, updatedAt: true },
    }),
    prisma.domainReliability.findMany({
      where: { reliabilityTier: "unstable" },
      select: { domain: true },
    }),
    prisma.responsibility.findMany({
      where: { userId: user.id },
      select: { id: true },
    }),
  ]);

  const responsibilityHealthMap = new Map<string, string>();
  for (const r of allResponsibilities) {
    const health = await computeResponsibilityHealth(prisma, r.id);
    responsibilityHealthMap.set(r.id, health);
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const userResponsibilityIds = allResponsibilities.map((r) => r.id);
  const [successToday, blockedToday, recoveredToday, timeSavedToday, valueGeneratedToday, executionTimeUsed] = await Promise.all([
    prisma.runInsight.count({
      where: {
        responsibilityId: { in: userResponsibilityIds },
        result: "success",
        createdAt: { gte: todayStart },
      },
    }),
    prisma.runInsight.count({
      where: {
        responsibilityId: { in: userResponsibilityIds },
        result: "blocked",
        createdAt: { gte: todayStart },
      },
    }),
    prisma.runInsight.count({
      where: {
        responsibilityId: { in: userResponsibilityIds },
        result: { in: ["success", "failed"] },
        createdAt: { gte: todayStart },
        blockedReason: { not: null },
      },
    }),
  ]);

  return (
    <main style={{ maxWidth: 800, margin: "0 auto" }}>
      <h1>Autopilot</h1>
      <p style={{ color: "#94a3b8", marginTop: "0.25rem" }}>
        What ExecutionOS handled, what it needs you for, and what it will do next.
      </p>

      <AutopilotClient
        owned={verifiedRuns.map((r) => ({
          id: r.id,
          taskId: r.taskId,
          name: r.responsibility.name,
          summary: r.summary,
          endedAt: r.endedAt,
        }))}
        needsYou={needsYou.map((r) => ({
          id: r.id,
          name: r.name,
          intent: r.intent,
          primaryDomain: r.primaryDomain,
          lastRun: r.runs[0] ? { taskId: r.runs[0].taskId, result: r.runs[0].result } : null,
        }))}
        inProgress={runningTasks}
        monitors={monitors.map((m) => ({
          id: m.id,
          name: m.name,
          status: m.status,
          lastRun: m.runs[0] ? { startedAt: m.runs[0].startedAt, result: m.runs[0].result } : null,
        }))}
        proofPacks={proofTasks}
        unstableDomains={unstableDomains.map((d) => d.domain)}
        responsibilityHealth={Object.fromEntries(responsibilityHealthMap)}
        executionTrends={{
          successToday,
          blockedToday,
          recoveredToday,
        }}
        economicInsights={{
          timeSavedToday: Math.round(timeSavedToday * 10) / 10,
          valueGeneratedToday: Math.round(valueGeneratedToday * 100) / 100,
          executionTimeUsedMinutes: Math.round(executionTimeUsed * 10) / 10,
        }}
      />
    </main>
  );
}
