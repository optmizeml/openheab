import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { ResponsibilitiesClient } from "./ResponsibilitiesClient";

export default async function ResponsibilitiesPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const responsibilities = await prisma.responsibility.findMany({
    where: { userId: user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 3 },
    },
  });

  return (
    <main style={{ maxWidth: 800, margin: "0 auto" }}>
      <h1>Guards</h1>
      <p style={{ color: "#94a3b8", marginTop: "0.25rem" }}>
        Persistent outcome ownership. ExecutionOS keeps running until verified or you pause.
      </p>
      <p style={{ marginTop: "1rem" }}>
        <Link
          href="/app/responsibilities/new"
          style={{
            display: "inline-block",
            padding: "0.5rem 1rem",
            background: "#2563eb",
            color: "#fff",
            borderRadius: 8,
            textDecoration: "none",
            fontWeight: 600,
          }}
        >
          New responsibility
        </Link>
      </p>
      <ResponsibilitiesClient responsibilities={responsibilities} />
    </main>
  );
}
