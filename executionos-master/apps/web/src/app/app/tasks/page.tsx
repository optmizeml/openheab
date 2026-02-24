import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export default async function TasksPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    redirect("/api/auth/signin");
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    redirect("/api/auth/signin");
  }
  const tasks = await prisma.task.findMany({
    where: { createdById: user.id },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <main style={{ maxWidth: 720, margin: "0 auto" }}>
      <h1>Recent tasks</h1>
      <p><Link href="/app" style={{ color: "#94a3b8" }}>← Task box</Link></p>
      <ul style={{ listStyle: "none", padding: 0, marginTop: "1rem" }}>
        {tasks.length === 0 ? (
          <li style={{ color: "#64748b" }}>No tasks yet. Create one from the task box.</li>
        ) : (
          tasks.map((t) => (
            <li
              key={t.id}
              style={{
                padding: "0.75rem",
                background: "#1a1a1a",
                borderRadius: 8,
                marginBottom: "0.5rem",
              }}
            >
              <strong>{t.status}</strong> — {t.intent.slice(0, 80)}
              {t.intent.length > 80 ? "…" : ""}
              <br />
              <small style={{ color: "#64748b" }}>
                {t.id} · {new Date(t.createdAt).toISOString()}
              </small>
            </li>
          ))
        )}
      </ul>
    </main>
  );
}
