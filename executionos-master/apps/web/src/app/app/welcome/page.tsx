import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { WelcomeClient } from "./WelcomeClient";

export default async function WelcomePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/api/auth/signin");
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) redirect("/api/auth/signin");

  const onboarding = await prisma.userOnboarding.findUnique({
    where: { userId: user.id },
  });

  if (onboarding?.completed) {
    redirect("/app/autopilot");
  }

  return (
    <main style={{ maxWidth: 600, margin: "0 auto", padding: "2rem 1rem" }}>
      <WelcomeClient userId={user.id} />
    </main>
  );
}
