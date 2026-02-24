/**
 * Connect session: tied to device + domain. Opens device browser to domain login;
 * on "I'm logged in" saves state to DeviceSession and unblocks NO_SESSION nodes.
 */
import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import type { BrowserContext, Page } from "playwright";
import type { PrismaClient } from "@prisma/client";
import { ensureDevice, launchPersistentContextForDevice } from "./device/deviceManager";
import { saveDomainSession } from "./device/sessionManager";

const CONNECT_SESSION_TTL_MS = 10 * 60 * 1000; // 10 minutes

interface ConnectSessionEntry {
  page: Page;
  context: BrowserContext;
  userId: string;
  domain: string;
  deviceId: string;
  connectSessionId: string;
  createdAt: number;
  expireTimer: NodeJS.Timeout;
  prisma: PrismaClient;
}

const sessions = new Map<string, ConnectSessionEntry>();

function expireSession(connectSessionId: string): void {
  const entry = sessions.get(connectSessionId);
  if (entry) {
    clearTimeout(entry.expireTimer);
    entry.page.close().catch(() => {});
    sessions.delete(connectSessionId);
    entry.prisma.connectSession
      .update({
        where: { id: connectSessionId },
        data: { status: "expired" },
      })
      .catch(() => {});
  }
}

/**
 * Start a connect session: ensure device, open device browser to domain, create ConnectSession record.
 * Returns connectSessionId (ConnectSession.id). Session expires after 10 minutes.
 */
export async function startConnectSession(
  prisma: PrismaClient,
  userId: string,
  domain: string
): Promise<string> {
  const device = await ensureDevice(prisma, userId);
  const normalizedDomain = domain?.trim() || "default";
  const expiresAt = new Date(Date.now() + CONNECT_SESSION_TTL_MS);

  const connectRecord = await prisma.connectSession.create({
    data: {
      deviceId: device.id,
      userId,
      domain: normalizedDomain,
      status: "open",
      expiresAt,
    },
  });

  const context = await launchPersistentContextForDevice(prisma, device.id);
  const url = normalizedDomain.startsWith("http")
    ? normalizedDomain
    : `https://${normalizedDomain}`;
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});

  const expireTimer = setTimeout(() => {
    expireSession(connectRecord.id);
  }, CONNECT_SESSION_TTL_MS);

  sessions.set(connectRecord.id, {
    page,
    context,
    userId,
    domain: normalizedDomain,
    deviceId: device.id,
    connectSessionId: connectRecord.id,
    createdAt: Date.now(),
    expireTimer,
    prisma,
  });

  return connectRecord.id;
}

/**
 * Complete connect session: capture storageState, save to DeviceSession for domain,
 * mark ConnectSession completed, then call onEnqueueBlockedNodes.
 */
export async function completeConnectSession(
  connectSessionId: string,
  prisma: PrismaClient,
  onEnqueueBlockedNodes?: () => Promise<void>
): Promise<{ ok: true; userId: string }> {
  const entry = sessions.get(connectSessionId);
  if (!entry) {
    throw new Error("Connect session not found or expired");
  }
  clearTimeout(entry.expireTimer);
  sessions.delete(connectSessionId);

  try {
    const tmpPath = path.join(
      os.tmpdir(),
      `executionos-connect-${connectSessionId}.json`
    );
    await entry.context.storageState({ path: tmpPath });
    const content = await fs.readFile(tmpPath, "utf8");
    await fs.unlink(tmpPath).catch(() => {});

    await saveDomainSession(prisma, entry.userId, entry.domain, content);
    await prisma.connectSession.update({
      where: { id: connectSessionId },
      data: { status: "completed" },
    });
  } finally {
    await entry.page.close().catch(() => {});
  }

  if (onEnqueueBlockedNodes) {
    await onEnqueueBlockedNodes();
  }

  return { ok: true, userId: entry.userId };
}

export interface ConnectSessionEntryPublic {
  context: BrowserContext;
  userId: string;
  domain: string;
  createdAt: number;
}

export function getConnectSession(
  connectSessionId: string
): ConnectSessionEntryPublic | undefined {
  const entry = sessions.get(connectSessionId);
  if (!entry) return undefined;
  return {
    context: entry.context,
    userId: entry.userId,
    domain: entry.domain,
    createdAt: entry.createdAt,
  };
}
