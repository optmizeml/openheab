import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { OUTCOME_MODULES } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { OutcomeCards } from "./OutcomeCards";

export default async function OutcomesPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    redirect("/api/auth/signin");
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const runsByOutcome = await prisma.outcomeRun.groupBy({
    by: ["outcomeId"],
    where: { userId: user.id },
    _count: { id: true },
    orderBy: { outcomeId: "asc" },
  });
  const countByOutcome = Object.fromEntries(runsByOutcome.map((r) => [r.outcomeId, r._count.id]));

  return (
    <main style={{ maxWidth: 800, margin: "0 auto", padding: "1rem" }}>
      <h1>Outcome catalog</h1>
      <p>
        <Link href="/app" style={{ color: "#94a3b8" }}>← Task box</Link>
      </p>
      <p style={{ color: "#94a3b8", fontSize: "0.95rem" }}>
        Run outcomes (browser-first, no API keys). Each module suggests intents, verification, and approvals.
      </p>
      <OutcomeCards modules={OUTCOME_MODULES} runCounts={countByOutcome} />
    </main>
  );
}
