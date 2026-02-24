import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { PolicyForm } from "./PolicyForm";

export default async function PolicyPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  let profile = await prisma.policyProfile.findUnique({
    where: { userId: user.id },
  });
  if (!profile) {
    profile = await prisma.policyProfile.create({
      data: { userId: user.id, evidenceLevel: "standard" },
    });
  }

  return (
    <main style={{ maxWidth: 560, margin: "0 auto", padding: "1rem" }}>
      <p>
        <Link href="/app" style={{ color: "#94a3b8" }}>← App</Link>
      </p>
      <h1>Policy</h1>
      <p style={{ color: "#94a3b8", marginBottom: "1rem" }}>
        Control how much evidence is stored for each task run. Minimal keeps only screenshots and URL; full keeps redacted page text and DOM samples.
      </p>
      <PolicyForm initialEvidenceLevel={profile.evidenceLevel} />
    </main>
  );
}
