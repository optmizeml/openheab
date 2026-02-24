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
  if (!user) return NextResponse.json({ monitors: [] });

  const monitors = await prisma.monitor.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 5 },
    },
  });
  return NextResponse.json({ monitors });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { name?: string; intent?: string; intervalSec?: number; mode?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const intent = typeof body.intent === "string" ? body.intent.trim() : "";
  const intervalSec = typeof body.intervalSec === "number" ? Math.max(60, Math.min(86400, body.intervalSec)) : 3600;
  const mode = body.mode === "until_resolved" ? "until_resolved" : "interval";
  if (!name || !intent) {
    return NextResponse.json({ error: "name and intent required" }, { status: 400 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const monitor = await prisma.monitor.create({
    data: {
      userId: user.id,
      name,
      intent,
      scheduleType: "interval",
      intervalSec,
      mode,
      status: mode === "until_resolved" ? "running" : null,
      enabled: true,
    },
  });
  return NextResponse.json({ monitor });
}
