import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { OUTCOME_MODULES } from "@executionos/core";
import { NewResponsibilityForm } from "./NewResponsibilityForm";

export default async function NewResponsibilityPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const outcomeOptions = OUTCOME_MODULES.map((m) => ({ id: m.id, name: m.name }));

  return (
    <main style={{ maxWidth: 560, margin: "0 auto" }}>
      <p><Link href="/app/responsibilities" style={{ color: "#94a3b8" }}>← Responsibilities</Link></p>
      <h1>New responsibility</h1>
      <p style={{ color: "#94a3b8", marginTop: "0.25rem" }}>
        Define an outcome ExecutionOS will own until verified or you pause it.
      </p>
      <NewResponsibilityForm outcomeOptions={outcomeOptions} />
    </main>
  );
}
