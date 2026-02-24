import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { playbookId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const playbookId = typeof body.playbookId === "string" ? body.playbookId : "";
  if (!playbookId) {
    return NextResponse.json({ error: "playbookId required" }, { status: 400 });
  }

  const prisma = createPrismaClient();
  const playbook = await prisma.sitePlaybook.findUnique({
    where: { id: playbookId },
  });
  if (!playbook) {
    return NextResponse.json({ error: "Playbook not found" }, { status: 404 });
  }

  const existing = await prisma.skill.findFirst({
    where: { domain: playbook.domain, goalType: playbook.goalType },
    orderBy: { version: "desc" },
  });
  const version = (existing?.version ?? 0) + 1;

  const skill = await prisma.skill.create({
    data: {
      name: `${playbook.domain} — ${playbook.goalType}`,
      domain: playbook.domain,
      goalType: playbook.goalType,
      version,
      skillJson: (playbook.playbookJson ?? {}) as object,
      successRate: playbook.successRate ?? undefined,
    },
  });
  return NextResponse.json({ skill });
}
