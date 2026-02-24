import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { createPrismaClient } from "@executionos/core";
import { authOptions } from "@/lib/auth";
import * as fs from "fs/promises";
import * as path from "path";
import PDFDocument from "pdfkit";

const EVIDENCE_DIR = process.env.EVIDENCE_STORAGE_DIR ?? path.join(process.cwd(), ".evidence");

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

  const task = await prisma.task.findFirst({
    where: { id: params.id, createdById: user.id },
    include: {
      runs: {
        where: { taskGraphId: { not: null } },
        orderBy: { startedAt: "desc" },
        take: 1,
        include: {
          nodes: {
            orderBy: { orderIndex: "asc" },
            include: { evidence: { orderBy: { createdAt: "asc" } } },
          },
        },
      },
    },
  });
  if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const run = task.runs[0];
  if (!run) return NextResponse.json({ error: "No run" }, { status: 400 });

  const nodes = run.nodes ?? [];
  const lastNode = nodes.length > 0 ? (nodes[nodes.length - 1] ?? null) : null;

  const chunks: Buffer[] = [];
  const doc = new PDFDocument({ margin: 50 });
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  doc.fontSize(18).text("Task Proof Pack", { align: "center" });
  doc.moveDown();
  doc.fontSize(12).text(`Intent: ${task.intent}`, { align: "left" });
  doc.text(`Status: ${task.status}`);
  doc.text(`Result: ${task.resultSummary ?? run.result ?? "—"}`);
  doc.text(`Run: ${run.result ?? "—"}${run.endedAt ? ` (${new Date(run.endedAt).toISOString()})` : ""}`);
  doc.moveDown();

  doc.fontSize(14).text("Timeline", { underline: true });
  doc.fontSize(10);
  for (const node of nodes) {
    doc.text(
      `${node.nodeId} — ${node.type}: ${node.status}${node.outputSummary ? ` — ${String(node.outputSummary).slice(0, 80)}` : ""}`
    );
    if (node.startedAt) doc.text(`  Started: ${new Date(node.startedAt).toISOString()}`);
    if (node.endedAt) doc.text(`  Ended: ${new Date(node.endedAt).toISOString()}`);
    if (node.errorCode) doc.text(`  Error: ${node.errorCode}`, { continued: false });
    doc.moveDown(0.5);
  }
  doc.moveDown();

  const verifyNodes = nodes.filter((n) => n.type === "verify");
  if (verifyNodes.length > 0) {
    doc.fontSize(14).text("Verification results", { underline: true });
    doc.fontSize(10);
    for (const n of verifyNodes) {
      const out = n.outputParams as { verified?: boolean; reason?: string; matched?: string } | null;
      doc.text(`${n.nodeId}: ${out?.verified ? "Verified" : "Not verified"}${out?.reason ? ` — ${out.reason}` : ""}`);
      if (out?.matched) doc.text(`  Matched: ${out.matched}`);
    }
    doc.moveDown();
  }

  const allEvidence = nodes.flatMap((n) => (n.evidence ?? []).map((e) => ({ ...e, nodeId: n.nodeId })));
  const pageSnapshots = allEvidence.filter((e) => e.type === "page_snapshot");
  const files = allEvidence.filter((e) => e.type === "file");
  if (pageSnapshots.length > 0 || files.length > 0) {
    doc.fontSize(14).text("Evidence", { underline: true });
    doc.fontSize(10);
    doc.text(`Page snapshots: ${pageSnapshots.length}`);
    doc.text(`File downloads: ${files.length}`);
    for (const f of files) {
      const meta = f.metadata as { filePath?: string } | null;
      doc.text(`  — ${meta?.filePath ?? f.uri}`);
    }
  }

  doc.end();

  await new Promise<void>((resolve, reject) => {
    doc.on("end", () => resolve());
    doc.on("error", reject);
  });
  const pdfBuffer = Buffer.concat(chunks);

  await fs.mkdir(EVIDENCE_DIR, { recursive: true });
  const filename = `proof-pack-${task.id}-${Date.now()}.pdf`;
  const filePath = path.join(EVIDENCE_DIR, filename);
  await fs.writeFile(filePath, pdfBuffer);
  const uri = `file://${path.resolve(filePath)}`;

  if (lastNode) {
    const ev = await prisma.evidence.create({
      data: {
        nodeId: lastNode.id,
        type: "report",
        uri,
        metadata: {
          taskId: task.id,
          runId: run.id,
          intent: task.intent,
          status: task.status,
          generatedAt: new Date().toISOString(),
        },
      },
    });
    await prisma.evidenceAccessLog.create({
      data: {
        evidenceId: ev.id,
        userId: user.id,
        taskId: task.id,
        action: "download_report",
        ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? null,
        userAgent: request.headers.get("user-agent") ?? null,
      },
    });
  }

  return new NextResponse(pdfBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="proof-pack-${params.id}.pdf"`,
      "Cache-Control": "private, max-age=60",
    },
  });
}
