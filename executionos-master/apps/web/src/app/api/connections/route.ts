import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

/**
 * GET /api/connections
 * Returns ExecutionOS Device status and connected domains (DeviceSession list).
 * Device is created when user first uses Connect (startConnectSession).
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ device: null, sessions: [] });
  }

  const device = await prisma.device.findUnique({
    where: { ownerUserId: user.id },
    include: {
      sessions: { orderBy: { lastUsedAt: "desc" } },
    },
  });

  if (!device) {
    return NextResponse.json({
      device: null,
      sessions: [],
    });
  }

  return NextResponse.json({
    device: {
      id: device.id,
      status: device.status,
    },
    sessions: device.sessions.map((s) => ({
      id: s.id,
      domain: s.domain,
      health: s.health,
      lastUsedAt: s.lastUsedAt,
      notes: s.notes,
    })),
  });
}
