import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { ConnectionsClient } from "./ConnectionsClient";

export default async function ConnectionsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    redirect("/api/auth/signin");
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const device = await prisma.device.findUnique({
    where: { ownerUserId: user.id },
    include: {
      sessions: { orderBy: { lastUsedAt: "desc" } },
    },
  });

  const deviceData = device
    ? {
        id: device.id,
        status: device.status,
      }
    : null;
  const sessions = (device?.sessions ?? []).map((s) => ({
    id: s.id,
    domain: s.domain,
    health: s.health,
    lastUsedAt: s.lastUsedAt,
    notes: s.notes,
  }));

  return (
    <main style={{ maxWidth: 720, margin: "0 auto", padding: "1rem" }}>
      <h1>Connections</h1>
      <p>
        <Link href="/app" style={{ color: "#94a3b8" }}>← Task box</Link>
      </p>
      <p style={{ color: "#94a3b8", fontSize: "0.95rem" }}>
        ExecutionOS Device and connected domains. Connect or reconnect to fix session health.
      </p>
      <ConnectionsClient
        device={deviceData}
        sessions={sessions}
      />
    </main>
  );
}
