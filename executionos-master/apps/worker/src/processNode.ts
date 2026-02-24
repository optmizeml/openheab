import {
  createPrismaClient,
  logger,
  executeTool,
  getRunnableNodeIds,
  hasTool,
  maybeFailRunIfNoProgress,
  recordPlaybookOnSuccess,
  finalizeRun,
  isDomainDegraded,
  getDomainForRun,
} from "@executionos/core";
import { markSessionNeedsUser, markSessionExpired, markSessionCaptcha } from "@executionos/browser";
import { taskStepQueue, type TaskNodeJobPayload } from "./queue.js";

/**
 * Run a single Node: execute its tool via Tool Bus, update Node status, enqueue next runnable nodes.
 */
export async function processNode(payload: TaskNodeJobPayload): Promise<void> {
  const prisma = createPrismaClient();
  const { taskId, runId, nodeId, userId } = payload;

  const node = await prisma.node.findFirst({
    where: { id: nodeId, taskRunId: runId },
    include: { run: true },
  });
  if (!node) {
    logger.warn({ taskId, runId, nodeId }, "Node not found");
    return;
  }

  const run = node.run as { paused?: boolean; cancelled?: boolean };
  if (run.cancelled) {
    await prisma.node.update({
      where: { id: nodeId },
      data: { status: "skipped", endedAt: new Date(), outputSummary: "Run cancelled" },
    });
    return;
  }
  if (run.paused) {
    await taskStepQueue.add(
      "node",
      { taskId, runId, nodeId, userId } satisfies TaskNodeJobPayload,
      { jobId: `node-${runId}-${nodeId}`, delay: 10_000 }
    );
    return;
  }

  const isApprovalNode = node.type === "human_approval" || node.type === "confirm_commit";
  if (node.status === "blocked" && isApprovalNode) {
    const approval = await prisma.approvalRequest.findFirst({
      where: { nodeId, taskId, status: "approved" },
    });
    if (approval) {
      await prisma.node.update({
        where: { id: nodeId },
        data: { status: "completed", endedAt: new Date(), outputSummary: "Approved" },
      });
      await enqueueNextRunnable(prisma, taskId, runId, userId);
      await maybeCompleteRun(prisma, taskId, runId);
    }
    return;
  }
  if (node.status !== "pending") {
    logger.info({ nodeId, status: node.status }, "Node already processed, skip");
    return;
  }

  if (node.type === "ask_user") {
    return;
  }

  if (isApprovalNode) {
    const existing = await prisma.approvalRequest.findFirst({
      where: { nodeId, taskId },
    });
    if (existing?.status === "pending") {
      await prisma.node.update({
        where: { id: nodeId },
        data: { status: "blocked", outputSummary: "Awaiting approval" },
      });
      return;
    }
    if (existing?.status === "denied") {
      await prisma.node.update({
        where: { id: nodeId },
        data: { status: "failed", endedAt: new Date(), errorCode: "DENIED", outputSummary: "User denied" },
      });
      await finalizeRun(prisma, runId, "cancelled", "User denied approval", {
        errorMessage: "User denied approval",
        taskStatus: "Cancelled",
      });
      return;
    }
    const reason = (node.inputParams as { reason?: string; actionText?: string })?.reason
      ?? (node.inputParams as { reason?: string; actionText?: string })?.actionText
      ?? "Approval required";
    const kind = node.type === "confirm_commit" ? "confirm_commit" : "approval";
    const optionsJson = node.type === "confirm_commit"
      ? (node.inputParams as { actionText?: string; snapshotLabel?: string })
      : undefined;
    await prisma.approvalRequest.create({
      data: {
        taskId,
        nodeId,
        kind,
        reason,
        optionsJson: optionsJson ? (optionsJson as object) : undefined,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "pending",
      },
    });
    await prisma.node.update({
      where: { id: nodeId },
      data: { status: "blocked", outputSummary: "Awaiting approval" },
    });
    return;
  }

  const policyProfile = await prisma.policyProfile.findUnique({
    where: { userId },
    select: { evidenceLevel: true },
  });
  const evidenceLevel = policyProfile?.evidenceLevel;
  const validLevel: "minimal" | "standard" | "full" =
    evidenceLevel === "minimal" || evidenceLevel === "full" ? evidenceLevel : "standard";
  const ctx = {
    prisma,
    userId,
    taskId,
    runId,
    nodeId,
    idempotencyKey: node.idempotencyKey ?? undefined,
    policy: { evidenceLevel: validLevel },
  };

  const toolName = resolveToolForNode(node);
  const rawInput = (node.inputParams as Record<string, unknown>) ?? {};
  const input = await resolvePrevRefs(prisma, runId, node, rawInput);

  const navTools = ["browser.goto", "browser.open", "browser.routeToGoal", "browser.navigateToSection"];
  if (navTools.includes(toolName)) {
    const url = (input.url ?? input.targetUrl) as string | undefined;
    let domain = "default";
    if (typeof url === "string" && url.length > 0) {
      try {
        domain = new URL(url).hostname.replace(/^www\./, "") || "default";
      } catch {
        domain = await getDomainForRun(prisma, runId);
      }
    } else {
      domain = await getDomainForRun(prisma, runId);
    }
    if (domain !== "default" && (await isDomainDegraded(prisma, domain))) {
      logger.info({ domain, taskId, runId, nodeId }, "Domain degraded, re-queue in 15m");
      await taskStepQueue.add(
        "node",
        { taskId, runId, nodeId, userId } satisfies TaskNodeJobPayload,
        { jobId: `node-${runId}-${nodeId}`, delay: 15 * 60 * 1000 }
      );
      return;
    }
  }

  await prisma.node.update({
    where: { id: nodeId },
    data: { status: "running", startedAt: new Date() },
  });

  try {
    const result = await executeTool(ctx, toolName, input);
    if (
      toolName === "browser.navigateToSection" &&
      (result.output as { reached?: boolean })?.reached === false
    ) {
      throw Object.assign(new Error("Navigation did not reach goal (low confidence)"), {
        code: "NAVIGATION_FAILED",
      });
    }
    const out = result.output as Record<string, unknown>;
    const task = await prisma.task.findUnique({ where: { id: taskId }, select: { primaryDomain: true } });
    const domainForEscalation = (input as { domain?: string })?.domain ?? task?.primaryDomain ?? "default";
    if (toolName === "browser.findLoginWall" && out?.loginDetected === true) {
      await markSessionExpired(prisma, userId, domainForEscalation, "login wall detected").catch(() => {});
      throw Object.assign(new Error("Login wall detected; connect session and log in"), { code: "NEEDS_USER" });
    }
    if (toolName === "browser.detect2FA" && out?.needsCode === true) {
      await markSessionNeedsUser(prisma, userId, domainForEscalation, "2FA required").catch(() => {});
      throw Object.assign(new Error("2FA required; complete in device then retry"), { code: "NEEDS_USER" });
    }
    if (toolName === "browser.detectCaptcha" && out?.captcha === true) {
      await markSessionCaptcha(prisma, userId, domainForEscalation, "captcha").catch(() => {});
      throw Object.assign(new Error("Captcha detected; complete in device"), { code: "CAPTCHA" });
    }
    await prisma.node.update({
      where: { id: nodeId },
      data: {
        status: "completed",
        endedAt: new Date(),
        outputParams: result.output as object,
        outputSummary: summarizeOutput(result.output),
      },
    });
    const fallbackOf = (node.inputParams as { fallbackOf?: string } | null)?.fallbackOf;
    if (fallbackOf) {
      await prisma.node.updateMany({
        where: {
          taskRunId: runId,
          nodeId: fallbackOf,
          status: { not: "completed" },
        },
        data: {
          status: "completed",
          endedAt: new Date(),
          outputSummary: "Succeeded via fallback",
        },
      });
    }
    await enqueueNextRunnable(prisma, taskId, runId, userId);
    await maybeCompleteRun(prisma, taskId, runId);
  } catch (err) {
    const code = (err as Error & { code?: string }).code ?? (err as Error).name ?? "ExecutionError";
    const isNoSession = code === "NO_SESSION";
    const isNeedsUser = code === "NEEDS_USER";
    const isCaptchaOrLogin = code === "CAPTCHA" || code === "LOGIN_REQUIRED";
    const isUnknownLayout = code === "UNKNOWN_LAYOUT";
    const isTimeout = code === "TIMEOUT";
    const isRateLimited = code === "RATE_LIMITED";
    const isSelectorMissing = code === "SELECTOR_MISSING";
    logger.error({ err, nodeId, toolName, code }, "Node execution failed");

    const outputParams = (node.inputParams as Record<string, unknown>) ?? {};
    const repairAttempts = (outputParams.repairAttempts as number) ?? 0;

    if (isSelectorMissing && repairAttempts < 1) {
      await prisma.node.update({
        where: { id: nodeId },
        data: {
          status: "pending",
          startedAt: null,
          endedAt: null,
          errorCode: null,
          outputSummary: null,
          inputParams: { ...outputParams, repairAttempts: 1 } as object,
        },
      });
      await taskStepQueue.add(
        "node",
        { taskId, runId, nodeId, userId } satisfies TaskNodeJobPayload,
        { jobId: `node-${runId}-${nodeId}`, delay: 2000 }
      );
      return;
    }

    await prisma.node.update({
      where: { id: nodeId },
      data: {
        status: "failed",
        endedAt: new Date(),
        errorCode: code,
        outputSummary: err instanceof Error ? err.message : "Unknown error",
      },
    });

    const isNavigationFailure =
      code === "NAVIGATION_FAILED" ||
      (code === "SELECTOR_MISSING" && (outputParams.repairAttempts as number) >= 1) ||
      code === "UNKNOWN_LAYOUT";
    const onFailure = (node.inputParams as { onFailure?: string[] } | null)?.onFailure;
    if (isNavigationFailure && onFailure?.length) {
      await prisma.node.updateMany({
        where: { taskRunId: runId, nodeId: { in: onFailure }, status: { not: "completed" } },
        data: { status: "pending" },
      });
      await enqueueNextRunnable(prisma, taskId, runId, userId);
      return;
    }

    if (isCaptchaOrLogin || isNeedsUser || isUnknownLayout || isTimeout) {
      const askUser = await prisma.node.findFirst({
        where: { taskRunId: runId, type: "ask_user" },
        select: { id: true, status: true },
      });
      if (askUser) {
        await prisma.node.update({
          where: { id: askUser.id },
          data: { status: "pending" },
        });
        await taskStepQueue.add(
          "node",
          { taskId, runId, nodeId: askUser.id, userId } satisfies TaskNodeJobPayload,
          { jobId: `node-${runId}-${askUser.id}` }
        );
      }
      const blockedMessage =
        code === "CAPTCHA"
          ? "Captcha required"
          : code === "LOGIN_REQUIRED"
            ? "Login required"
            : code === "NEEDS_USER"
              ? "Complete 2FA or verification in device, then retry"
              : code === "TIMEOUT"
                ? "Timed out waiting for verification"
                : "Blocked";
      const summary =
        code === "CAPTCHA"
          ? "Solve captcha in connect session"
          : code === "LOGIN_REQUIRED"
            ? "Connect browser session and log in"
            : code === "NEEDS_USER"
              ? "Open device and complete step, then click I've done it → retry"
              : code === "TIMEOUT"
                ? "Timed out; check result and click I've done it if complete"
                : "Page layout not recognized; complete the step in connect session";
      await finalizeRun(prisma, runId, "blocked", summary, {
        errorMessage: blockedMessage,
        taskStatus: "Blocked",
      });
      return;
    }

    if (isRateLimited) {
      const rateLimitRetries = ((outputParams.rateLimitRetryCount as number) ?? 0) + 1;
      const delayMs = Math.min(15 * 60 * 1000, 60_000 * Math.pow(2, rateLimitRetries - 1));
      await prisma.node.update({
        where: { id: nodeId },
        data: {
          status: "pending",
          startedAt: null,
          endedAt: null,
          errorCode: null,
          outputSummary: null,
          inputParams: { ...outputParams, rateLimitRetryCount: rateLimitRetries } as object,
        },
      });
      await taskStepQueue.add(
        "node",
        { taskId, runId, nodeId, userId } satisfies TaskNodeJobPayload,
        { jobId: `node-${runId}-${nodeId}`, delay: delayMs }
      );
      return;
    }

    if (!isNoSession) {
      await maybeFailRunIfNoProgress(prisma, taskId, runId);
      const runAfter = await prisma.taskRun.findUnique({
        where: { id: runId },
        select: { result: true, errorMessage: true },
      });
      if (runAfter?.result) {
        const taskAfter = await prisma.task.findUnique({
          where: { id: taskId },
          select: { resultSummary: true, status: true },
        });
        await finalizeRun(prisma, runId, runAfter.result as "success" | "failed" | "blocked" | "cancelled", taskAfter?.resultSummary ?? "No progress", {
          errorMessage: runAfter.errorMessage ?? undefined,
          taskStatus: taskAfter?.status ?? "Failed",
        });
      }
    }
  }
}

function resolveToolForNode(node: { type: string; inputParams: unknown }): string {
  const params = node.inputParams as { tool?: string } | null;
  if (params?.tool && hasTool(params.tool)) return params.tool;
  return "noop";
}

async function resolvePrevRefs(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  runId: string,
  node: { dependsOn: unknown },
  raw: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const deps = (node.dependsOn as string[] | null) ?? [];
  if (deps.length === 0) return raw;
  const prevNodes = await prisma.node.findMany({
    where: { taskRunId: runId, nodeId: { in: deps }, status: "completed" },
    orderBy: { endedAt: "asc" },
    select: { outputParams: true },
  });
  const prevOutput: Record<string, unknown> = {};
  for (const n of prevNodes) {
    const o = (n.outputParams as Record<string, unknown> | null) ?? {};
    Object.assign(prevOutput, o);
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string" && v.startsWith("__prev:")) {
      const key = v.slice(7);
      out[k] = key ? prevOutput[key] : undefined;
    } else {
      out[k] = v;
    }
  }
  return out;
}

function summarizeOutput(output: unknown): string {
  if (output === null || output === undefined) return "Done";
  if (typeof output === "object" && "ok" in (output as object)) return "Done";
  if (typeof output === "string") return output.slice(0, 500);
  return "Done";
}

async function enqueueNextRunnable(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  taskId: string,
  runId: string,
  userId: string
): Promise<void> {
  const runRow = await prisma.taskRun.findUnique({
    where: { id: runId },
    select: { cancelled: true, paused: true },
  });
  if (runRow?.cancelled || runRow?.paused) return;
  const runnable = await getRunnableNodeIds(prisma, runId);
  for (const id of runnable) {
    await taskStepQueue.add(
      "node",
      { taskId, runId, nodeId: id, userId } satisfies TaskNodeJobPayload,
      { jobId: `node-${runId}-${id}` }
    );
  }
}

async function maybeCompleteRun(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  taskId: string,
  runId: string
): Promise<void> {
  const pending = await prisma.node.count({
    where: { taskRunId: runId, status: "pending" },
  });
  if (pending > 0) return;
  const running = await prisma.node.count({
    where: { taskRunId: runId, status: "running" },
  });
  if (running > 0) return;

  const verifyNodes = await prisma.node.findMany({
    where: { taskRunId: runId, type: "verify", status: "completed" },
    select: { outputParams: true },
  });
  const hasVerified =
    verifyNodes.length === 0 ||
    verifyNodes.some(
      (n) => n.outputParams && typeof n.outputParams === "object" && (n.outputParams as { verified?: boolean }).verified === true
    );
  if (verifyNodes.length > 0 && !hasVerified) {
    await finalizeRun(prisma, runId, "failed", "No verified completion", {
      errorMessage: "No verified completion",
      taskStatus: "Failed",
    });
    return;
  }

  await finalizeRun(prisma, runId, "success", "All nodes completed", {
    taskStatus: "Completed",
  });
  await recordPlaybookOnSuccess(prisma, taskId, runId).catch((e) =>
    logger.warn({ err: e, taskId, runId }, "Playbook record failed")
  );
}
