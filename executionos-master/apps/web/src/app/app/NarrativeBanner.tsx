import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export async function NarrativeBanner() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) return null;
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return null;

  const primaryMode = await prisma.primaryMode.findUnique({
    where: { userId: user.id },
  });

  const mode = (primaryMode?.mode ?? "money_guardian") as "money_guardian" | "inbox_operator" | "life_admin";

  const messages = {
    money_guardian: "ExecutionOS is watching your accounts.",
    inbox_operator: "ExecutionOS is managing your conversations.",
    life_admin: "ExecutionOS is handling tasks for you.",
  };

  return (
    <div style={{
      padding: "0.75rem 1rem",
      background: "#1e293b",
      borderBottom: "1px solid #334155",
      textAlign: "center",
    }}>
      <p style={{ margin: 0, color: "#94a3b8", fontSize: "0.9rem" }}>
        {messages[mode]}
      </p>
    </div>
  );
}
