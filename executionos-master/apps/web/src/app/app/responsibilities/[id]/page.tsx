import { getServerSession } from "next-auth";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { ResponsibilityDetailClient } from "./ResponsibilityDetailClient";

export default async function ResponsibilityDetailPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const responsibility = await prisma.responsibility.findFirst({
    where: { id: params.id, userId: user.id },
    include: { runs: { orderBy: { startedAt: "desc" }, take: 20 } },
  });
  if (!responsibility) notFound();

  return (
    <main style={{ maxWidth: 720, margin: "0 auto" }}>
      <p><Link href="/app/responsibilities" style={{ color: "#94a3b8" }}>← Responsibilities</Link></p>
      <h1>{responsibility.name}</h1>
      <p style={{ color: "#94a3b8" }}>{responsibility.intent}</p>
      <ResponsibilityDetailClient
        responsibility={{
          id: responsibility.id,
          name: responsibility.name,
          intent: responsibility.intent,
          status: responsibility.status,
          scheduleType: responsibility.scheduleType,
          intervalSec: responsibility.intervalSec,
          primaryDomain: responsibility.primaryDomain,
          monitorId: responsibility.monitorId,
        }}
        runs={responsibility.runs.map((r) => ({
          id: r.id,
          taskId: r.taskId,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          result: r.result,
          verified: r.verified,
          summary: r.summary,
        }))}
      />
    </main>
  );
}
