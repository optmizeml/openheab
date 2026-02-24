import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { ResponsibilityCreateWizard } from "./ResponsibilityCreateWizard";

export default async function CreateResponsibilityPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  return (
    <main style={{ maxWidth: 600, margin: "0 auto", padding: "2rem 1rem" }}>
      <ResponsibilityCreateWizard userId={user.id} />
    </main>
  );
}
