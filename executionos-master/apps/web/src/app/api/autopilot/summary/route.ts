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
  if (!user) return NextResponse.json({ needsYouCount: 0, verifiedTodayCount: 0 });

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [needsYouResponsibilities, verifiedRuns] = await Promise.all([
    prisma.responsibility.count({
      where: { userId: user.id, status: "needs_you" },
    }),
    prisma.responsibilityRun.count({
      where: {
        responsibility: { userId: user.id },
        verified: true,
        endedAt: { gte: todayStart },
      },
    }),
  ]);

  const needsYouTasks = await prisma.task.count({
    where: {
      createdById: user.id,
      status: "Blocked",
      runs: { some: { result: "blocked" } },
    },
  });

  return NextResponse.json({
    needsYouCount: needsYouResponsibilities + needsYouTasks,
    verifiedTodayCount: verifiedRuns,
  });
}
