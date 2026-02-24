import { NextResponse } from "next/server";
import { createPrismaClient } from "@executionos/core";
import { generateDailySummary } from "@executionos/core/src/launch/dailySummary";

export async function GET(request: Request) {
  // Simple auth check (in production, use proper cron secret)
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const prisma = createPrismaClient();
  const users = await prisma.user.findMany({
    select: { id: true },
  });

  for (const user of users) {
    await generateDailySummary(prisma, user.id).catch(() => {});
  }

  return NextResponse.json({ success: true, usersProcessed: users.length });
}
