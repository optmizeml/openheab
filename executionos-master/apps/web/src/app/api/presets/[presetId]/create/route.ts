import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { getPresetsForMode, type PrimaryMode } from "@executionos/core/src/positioning/presets";

export async function POST(
  request: Request,
  { params }: { params: { presetId: string } }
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

  const primaryMode = await prisma.primaryMode.findUnique({
    where: { userId: user.id },
  });

  const mode = (primaryMode?.mode ?? "money_guardian") as PrimaryMode;
  const presets = getPresetsForMode(mode);
  const preset = presets.find((p) => p.id === params.presetId);

  if (!preset) {
    return NextResponse.json({ error: "Preset not found" }, { status: 404 });
  }

  // Create responsibility from preset
  const responsibility = await prisma.responsibility.create({
    data: {
      userId: user.id,
      name: preset.name,
      intent: preset.intent,
      status: "active",
      scheduleType: preset.scheduleType,
      intervalSec: preset.intervalSec ?? null,
    },
  });

  return NextResponse.json({ id: responsibility.id });
}
