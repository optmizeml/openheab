import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { computeResponsibilityHealth } from "@executionos/core";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const responsibilities = await prisma.responsibility.findMany({
    where: { userId: user.id },
    select: { id: true },
  });

  const healthMap = new Map<string, string>();
  for (const r of responsibilities) {
    const health = await computeResponsibilityHealth(prisma, r.id);
    healthMap.set(r.id, health);
  }

  return NextResponse.json({
    health: Object.fromEntries(healthMap),
  });
}
