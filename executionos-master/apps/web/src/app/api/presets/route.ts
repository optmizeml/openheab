import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import { getPresetsForMode } from "@executionos/core/src/positioning/presets";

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

  const primaryMode = await prisma.primaryMode.findUnique({
    where: { userId: user.id },
  });

  const mode = (primaryMode?.mode ?? "money_guardian") as "money_guardian" | "inbox_operator" | "life_admin";
  const presets = getPresetsForMode(mode);

  return NextResponse.json({ presets });
}
