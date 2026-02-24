import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ owned: [], needsYou: [], inProgress: [], monitors: [], proofPacks: [] });

  const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [, responsibilitiesNeedsYou, , monitors, recentProofTasks] = await Promise.all([
    prisma.task.findMany({
      where: { createdById: user.id, createdAt: { gte: last24h }, status: "Completed" },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, intent: true, status: true, resultSummary: true, updatedAt: true },
    }),
    prisma.responsibility.findMany({
      where: { userId: user.id, status: "needs_you" },
      include: { runs: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
    prisma.responsibility.findMany({
      where: { userId: user.id, status: "active" },
      include: { runs: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
    prisma.monitor.findMany({
      where: { userId: user.id, enabled: true },
      include: { runs: { orderBy: { startedAt: "desc" }, take: 1 } },
    }),
    prisma.task.findMany({
      where: {
        createdById: user.id,
        status: { in: ["Completed", "Blocked", "Failed"] },
        runs: { some: { endedAt: { not: null } } },
      },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { id: true, intent: true, status: true, updatedAt: true },
    }),
  ]);

  const verifiedRuns = await prisma.responsibilityRun.findMany({
    where: { responsibility: { userId: user.id }, verified: true, endedAt: { gte: last24h } },
    orderBy: { endedAt: "desc" },
    take: 20,
    select: { id: true, taskId: true, summary: true, endedAt: true, responsibility: { select: { name: true } } },
  });

  const runningTasks = await prisma.task.findMany({
    where: { createdById: user.id, status: "Running" },
    orderBy: { updatedAt: "desc" },
    take: 10,
    select: { id: true, intent: true, status: true, updatedAt: true },
  });

  return NextResponse.json({
    owned: verifiedRuns.map((r) => ({
      id: r.id,
      taskId: r.taskId,
      name: r.responsibility.name,
      summary: r.summary,
      endedAt: r.endedAt,
    })),
    needsYou: responsibilitiesNeedsYou.map((r) => ({
      id: r.id,
      name: r.name,
      intent: r.intent,
      lastRun: r.runs[0],
    })),
    inProgress: runningTasks,
    monitors: monitors.map((m) => ({
      id: m.id,
      name: m.name,
      status: m.status,
      lastRun: m.runs[0],
    })),
    proofPacks: recentProofTasks,
  });
}
