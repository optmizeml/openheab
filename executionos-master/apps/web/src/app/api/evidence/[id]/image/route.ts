import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient, resolveEvidenceFilePath } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import * as fs from "fs/promises";
import * as path from "path";

const EVIDENCE_DIR_ABS = path.resolve(process.env.EVIDENCE_STORAGE_DIR ?? path.join(process.cwd(), ".evidence"));

export async function GET(
  request: Request,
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
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const evidence = await prisma.evidence.findFirst({
    where: { id: params.id },
    include: { node: { include: { run: { include: { task: true } } } } },
  });
  if (!evidence || !evidence.nodeId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const task = evidence.node?.run?.task as { id: string; createdById: string } | undefined;
  if (!task || task.createdById !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (evidence.type !== "page_snapshot" || !evidence.uri.startsWith("file://")) {
    return NextResponse.json({ error: "No image" }, { status: 404 });
  }

  const filePath = resolveEvidenceFilePath(EVIDENCE_DIR_ABS, evidence.uri);
  if (!filePath) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const realPath = await fs.realpath(filePath);
    if (!realPath.startsWith(EVIDENCE_DIR_ABS)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const buf = await fs.readFile(realPath);
    await prisma.evidenceAccessLog.create({
      data: {
        evidenceId: evidence.id,
        userId: user.id,
        taskId: task.id,
        action: "view_image",
        ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? null,
        userAgent: request.headers.get("user-agent") ?? null,
      },
    });
    return new NextResponse(buf, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
