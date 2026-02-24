import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { MonitorsList } from "./MonitorsList";

export default async function MonitorsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    redirect("/api/auth/signin");
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const monitors = await prisma.monitor.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 5 },
    },
  });

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "1rem" }}>
      <h1>Monitors</h1>
      <p>
        <Link href="/app" style={{ color: "#94a3b8" }}>← Task box</Link>
        {" · "}
        <Link href="/app/monitors/new" style={{ color: "#3b82f6" }}>New monitor</Link>
      </p>
      <p style={{ color: "#94a3b8", fontSize: "0.9rem" }}>
        Monitors run your intent on a schedule (e.g. check invoices daily, watch support replies).
      </p>
      <MonitorsList monitors={monitors} />
    </main>
  );
}
