import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";

const EVIDENCE_LEVELS = ["minimal", "standard", "full"] as const;
type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

function isEvidenceLevel(v: unknown): v is EvidenceLevel {
  return typeof v === "string" && EVIDENCE_LEVELS.includes(v as EvidenceLevel);
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let profile = await prisma.policyProfile.findUnique({
    where: { userId: user.id },
  });
  if (!profile) {
    profile = await prisma.policyProfile.create({
      data: {
        userId: user.id,
        evidenceLevel: "standard",
      },
    });
  }
  return NextResponse.json({
    evidenceLevel: profile.evidenceLevel,
    maxSpendPerTask: profile.maxSpendPerTask,
    maxSpendPerDay: profile.maxSpendPerDay,
    autoApproveLowRisk: profile.autoApproveLowRisk,
  });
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
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: { evidenceLevel?: unknown };
  try {
    body = (await request.json()) as { evidenceLevel?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const evidenceLevel = isEvidenceLevel(body.evidenceLevel) ? body.evidenceLevel : "standard";

  const profile = await prisma.policyProfile.upsert({
    where: { userId: user.id },
    create: { userId: user.id, evidenceLevel },
    update: { evidenceLevel },
  });
  return NextResponse.json({ evidenceLevel: profile.evidenceLevel });
}
