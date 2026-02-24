/**
 * Dynamic import of @executionos/browser so Playwright is not bundled by Next.js.
 * Use these wrappers only in API routes (server-side).
 */
import type { createPrismaClient } from "@executionos/core";

export async function startConnectSession(
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  userId: string,
  domain: string
): Promise<string> {
  const { startConnectSession: start } = await import(/* webpackIgnore: true */ "@executionos/browser");
  return start(prisma, userId, domain);
}

export async function completeConnectSession(
  connectSessionId: string,
  prisma: Awaited<ReturnType<typeof createPrismaClient>>,
  onEnqueueBlockedNodes?: () => Promise<void>
): Promise<{ ok: true; userId: string }> {
  const { completeConnectSession: complete } = await import(/* webpackIgnore: true */ "@executionos/browser");
  return complete(connectSessionId, prisma, onEnqueueBlockedNodes);
}
