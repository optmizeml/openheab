import { createPrismaClient } from "@executionos/core";
import { ProofShareClient } from "./ProofShareClient";
import { notFound } from "next/navigation";

export default async function ProofSharePage({
  params,
}: {
  params: { taskId: string };
}) {
  const prisma = createPrismaClient();
  const task = await prisma.task.findUnique({
    where: { id: params.taskId },
    include: {
      runs: {
        orderBy: { startedAt: "desc" },
        take: 1,
        include: {
          nodes: {
            where: { type: "verify", status: "completed" },
            take: 5,
          },
        },
      },
    },
  });

  if (!task || task.status !== "Completed") {
    notFound();
  }

  const latestRun = task.runs[0];
  const verified = latestRun?.nodes.some(
    (n) => (n.outputParams as { verified?: boolean } | null)?.verified === true
  );

  // Get outcome value if available
  const outcomeValue = await prisma.outcomeValue.findFirst({
    where: { taskId: task.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <main style={{ maxWidth: 700, margin: "0 auto", padding: "2rem 1rem", minHeight: "100vh" }}>
      <ProofShareClient
        task={{
          id: task.id,
          intent: task.intent,
          resultSummary: task.resultSummary,
          verified: verified ?? false,
          outcomeValue: outcomeValue?.estimatedValue ?? null,
        }}
      />
    </main>
  );
}
