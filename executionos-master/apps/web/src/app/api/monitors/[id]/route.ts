import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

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

  const monitor = await prisma.monitor.findFirst({
    where: { id: params.id, userId: user.id },
    include: { runs: { orderBy: { startedAt: "desc" }, take: 20 } },
  });
  if (!monitor) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(monitor);
}

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { enabled?: boolean; markResolved?: boolean };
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

  const monitor = await prisma.monitor.findFirst({
    where: { id: params.id, userId: user.id },
  });
  if (!monitor) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const updates: { enabled?: boolean; status?: string } = {};
  if (typeof body.enabled === "boolean") updates.enabled = body.enabled;
  if (body.markResolved === true) {
    updates.enabled = false;
    updates.status = "resolved";
  }
  if (Object.keys(updates).length > 0) {
    await prisma.monitor.update({
      where: { id: params.id },
      data: updates,
    });
  }
  const updated = await prisma.monitor.findUnique({
    where: { id: params.id },
    include: { runs: { orderBy: { startedAt: "desc" }, take: 5 } },
  });
  return NextResponse.json(updated);
}
