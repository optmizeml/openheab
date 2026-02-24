import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { MoneyGuardianClient } from "./MoneyGuardianClient";

export default async function MoneyGuardianPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  // Get or create primary mode
  let primaryMode = await prisma.primaryMode.findUnique({
    where: { userId: user.id },
  });
  if (!primaryMode) {
    primaryMode = await prisma.primaryMode.create({
      data: { userId: user.id, mode: "money_guardian" },
    });
  }

  // Fetch responsibilities mapped to money guardian outcomes
  const responsibilities = await prisma.responsibility.findMany({
    where: { userId: user.id },
    include: {
      runs: {
        orderBy: { startedAt: "desc" },
        take: 5,
        select: {
          id: true,
          result: true,
          verified: true,
          summary: true,
          startedAt: true,
          endedAt: true,
        },
      },
    },
  });

  // Map responsibilities to money guardian categories
  const activeSubscriptions = responsibilities.filter((r) =>
    r.intent.toLowerCase().includes("cancel") || r.intent.toLowerCase().includes("subscription")
  );
  const invoiceTasks = responsibilities.filter((r) =>
    r.intent.toLowerCase().includes("invoice") || r.intent.toLowerCase().includes("download")
  );
  const refundTasks = responsibilities.filter((r) =>
    r.intent.toLowerCase().includes("refund") || r.intent.toLowerCase().includes("recover")
  );
  const chargeTracking = responsibilities.filter((r) =>
    r.intent.toLowerCase().includes("charge") || r.intent.toLowerCase().includes("watch")
  );

  // Get recent outcome values
  const recentValue = await prisma.outcomeValue.aggregate({
    where: {
      userId: user.id,
      createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }, // last 30 days
    },
    _sum: { estimatedValue: true },
  });

  // Get upcoming bills (responsibilities with interval schedules)
  const upcomingBills = responsibilities.filter(
    (r) => r.scheduleType === "interval" && (r.intent.toLowerCase().includes("bill") || r.intent.toLowerCase().includes("invoice"))
  );

  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "2rem 1rem" }}>
      <MoneyGuardianClient
        activeSubscriptions={activeSubscriptions}
        invoiceTasks={invoiceTasks}
        refundTasks={refundTasks}
        chargeTracking={chargeTracking}
        upcomingBills={upcomingBills}
        recentValue={recentValue._sum.estimatedValue ?? 0}
      />
    </main>
  );
}
