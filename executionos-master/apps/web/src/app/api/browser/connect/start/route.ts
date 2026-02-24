import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { startConnectSession } from "@/lib/browserConnect";
import { authOptions } from "@/lib/auth";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const prisma = createPrismaClient();
  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
  });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  let body: { domain?: string } = {};
  try {
    body = await request.json();
  } catch {
    // no JSON body; use default domain
  }
  const domain = typeof body.domain === "string" ? body.domain : "default";

  const connectSessionId = await startConnectSession(prisma, user.id, domain);
  return NextResponse.json({ connectSessionId });
}
