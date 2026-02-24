import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

/**
 * DELETE /api/connections/sessions/[sessionId]
 * Remove (revoke) a device session for the current user's device.
 */
export async function DELETE(
  _request: Request,
  { params }: { params: { sessionId: string } }
) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const device = await prisma.device.findUnique({
    where: { ownerUserId: user.id },
    select: { id: true },
  });
  if (!device) return NextResponse.json({ error: "No device" }, { status: 404 });

  const deviceSession = await prisma.deviceSession.findFirst({
    where: { id: params.sessionId, deviceId: device.id },
  });
  if (!deviceSession) return NextResponse.json({ error: "Session not found" }, { status: 404 });

  await prisma.deviceSession.delete({
    where: { id: params.sessionId },
  });
  return NextResponse.json({ ok: true });
}
