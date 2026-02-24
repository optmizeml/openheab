import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await request.json();
  const { starterId, intent } = body;

  const responsibility = await prisma.responsibility.create({
    data: {
      userId: user.id,
      name: intent,
      intent,
      status: "active",
      scheduleType: starterId === "track_refunds" ? "until_resolved" : "interval",
      intervalSec: starterId === "download_invoices" ? 30 * 24 * 60 * 60 : 24 * 60 * 60, // monthly or daily
    },
  });

  // Mark onboarding as completed after first responsibility is created
  await prisma.userOnboarding.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      completed: true,
      firstResponsibilityCreatedAt: new Date(),
    },
    update: {
      completed: true,
      firstResponsibilityCreatedAt: new Date(),
    },
  });

  return NextResponse.json({ responsibilityId: responsibility.id });
}
