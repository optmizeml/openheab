import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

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
    orderBy: { createdAt: "desc" },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 1 },
    },
  });

  return NextResponse.json({ responsibilities });
}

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
  const { name, intent, scheduleType, intervalSec, approvalMode } = body;

  const responsibility = await prisma.responsibility.create({
    data: {
      userId: user.id,
      name: name ?? intent,
      intent,
      status: "active",
      scheduleType: scheduleType ?? "interval",
      intervalSec: scheduleType === "interval" ? (intervalSec ?? 24 * 60 * 60) : null,
    },
  });

  // Mark onboarding as completed if first responsibility created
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

  return NextResponse.json({ id: responsibility.id });
}
