import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { getMonitorQueue } from "@/lib/monitorQueue";

export async function GET(
  _request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const responsibility = await prisma.responsibility.findFirst({
    where: { id: params.id, userId: user.id },
    include: {
      runs: { orderBy: { startedAt: "desc" }, take: 20 },
    },
  });
  if (!responsibility) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(responsibility);
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { status?: string; name?: string; intent?: string; intervalSec?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const responsibility = await prisma.responsibility.findFirst({
    where: { id: params.id, userId: user.id },
  });
  if (!responsibility) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Only user-initiated pause/resume; needs_you, satisfied, error are finalizeRun-only.
  const updates: { status?: "active" | "paused"; name?: string; intent?: string; intervalSec?: number } = {};
  if (body.status === "paused" || body.status === "active") {
    updates.status = body.status;
  }
  if (typeof body.name === "string" && body.name.trim()) updates.name = body.name.trim();
  if (typeof body.intent === "string" && body.intent.trim()) updates.intent = body.intent.trim();
  if (typeof body.intervalSec === "number") updates.intervalSec = Math.max(60, Math.min(86400, body.intervalSec));

  if (Object.keys(updates).length > 0) {
    await prisma.responsibility.update({
      where: { id: params.id },
      data: updates,
    });
  }

  if (updates.status !== undefined && responsibility.monitorId) {
    await prisma.monitor.update({
      where: { id: responsibility.monitorId },
      data: { enabled: updates.status === "active" },
    });
  }

  const updated = await prisma.responsibility.findUnique({
    where: { id: params.id },
    include: { runs: { orderBy: { startedAt: "desc" }, take: 5 } },
  });
  return NextResponse.json(updated);
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const action = request.headers.get("x-action") ?? new URL(request.url).searchParams.get("action");
  if (action === "run") {
    const prisma = createPrismaClient();
    const user = await prisma.user.findUnique({
      where: { email: session.user.email },
    });
    if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const responsibility = await prisma.responsibility.findFirst({
      where: { id: params.id, userId: user.id },
      select: { monitorId: true },
    });
    if (!responsibility?.monitorId) {
      return NextResponse.json({ error: "Responsibility has no schedule or monitor" }, { status: 400 });
    }
    const queue = getMonitorQueue();
    if (queue) {
      await queue.add("run", { monitorId: responsibility.monitorId }, { jobId: `run-${params.id}-${Date.now()}` });
      return NextResponse.json({ ok: true, message: "Run enqueued" });
    }
    return NextResponse.json({ error: "Queue unavailable" }, { status: 503 });
  }
  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
