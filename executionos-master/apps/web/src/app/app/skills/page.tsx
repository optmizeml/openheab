import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { SkillsClient } from "./SkillsClient";

export default async function SkillsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const [playbooks, skills] = await Promise.all([
    prisma.sitePlaybook.findMany({
      orderBy: { lastUsedAt: "desc" },
      take: 50,
    }),
    prisma.skill.findMany({
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  const byDomain = new Map<string, { playbooks: typeof playbooks; skills: typeof skills }>();
  for (const p of playbooks) {
    if (!byDomain.has(p.domain)) byDomain.set(p.domain, { playbooks: [], skills: [] });
    const entry = byDomain.get(p.domain);
    if (entry) entry.playbooks.push(p);
  }
  for (const s of skills) {
    if (!byDomain.has(s.domain)) byDomain.set(s.domain, { playbooks: [], skills: [] });
    const entry = byDomain.get(s.domain);
    if (entry) entry.skills.push(s);
  }

  return (
    <main style={{ maxWidth: 800, margin: "0 auto" }}>
      <h1>Skills</h1>
      <p style={{ color: "#94a3b8", marginTop: "0.25rem" }}>
        Domain playbooks and promoted skills. Skills take precedence over playbooks and templates when compiling.
      </p>
      <SkillsClient
        domains={Array.from(byDomain.entries()).map(([domain, data]) => ({
          domain,
          playbooks: data.playbooks,
          skills: data.skills,
        }))}
      />
    </main>
  );
}
