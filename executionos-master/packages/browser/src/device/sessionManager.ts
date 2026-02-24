/**
 * Device session manager: per-domain session state (encrypted), health, needs_user.
 */
import type { PrismaClient } from "@prisma/client";
import { encrypt, decrypt } from "../vault";
import { setSessionHealth, normalizeDomain } from "./health";

export const NO_SESSION = "NO_SESSION";
export const NEEDS_USER = "NEEDS_USER";

export interface EnsureDomainSessionResult {
  ok: true;
  storageState?: string;
}

/**
 * Ensure a valid domain session exists for the user. Throws NO_SESSION or NEEDS_USER.
 */
export async function ensureDomainSession(
  prisma: PrismaClient,
  userId: string,
  domain: string
): Promise<EnsureDomainSessionResult> {
  const device = await prisma.device.findUnique({
    where: { ownerUserId: userId },
    include: { sessions: true },
  });
  if (!device) {
    const e = new Error("No device; connect a session first") as Error & { code?: string };
    e.code = NO_SESSION;
    throw e;
  }

  const session = await prisma.deviceSession.findUnique({
    where: {
      deviceId_domain: { deviceId: device.id, domain: normalizeDomain(domain) },
    },
  });

  if (!session?.storageStateEncryptedRef?.startsWith("vault:")) {
    const e = new Error(`No session for domain: ${domain}`) as Error & { code?: string };
    e.code = NO_SESSION;
    throw e;
  }

  if (session.health === "needs_user" || session.health === "captcha") {
    const e = new Error(
      `Session for ${domain} requires user action: ${session.notes || session.health}`
    ) as Error & { code?: string };
    e.code = NEEDS_USER;
    throw e;
  }

  if (session.health === "expired") {
    const e = new Error(`Session for ${domain} has expired`) as Error & { code?: string };
    e.code = NO_SESSION;
    throw e;
  }

  try {
    const blob = session.storageStateEncryptedRef.slice(6);
    const parsed = JSON.parse(decrypt(blob)) as { state?: string };
    const state = parsed.state ?? null;
    return { ok: true, storageState: state ?? undefined };
  } catch {
    const e = new Error("Invalid or expired session storage") as Error & { code?: string };
    e.code = NO_SESSION;
    throw e;
  }
}

/**
 * Get raw storage state for a domain (for worker to inject into context). Returns null if none or invalid.
 */
export async function getStorageStateForDomain(
  prisma: PrismaClient,
  userId: string,
  domain: string
): Promise<string | null> {
  const device = await prisma.device.findUnique({
    where: { ownerUserId: userId },
  });
  if (!device) return null;

  const session = await prisma.deviceSession.findUnique({
    where: {
      deviceId_domain: { deviceId: device.id, domain: normalizeDomain(domain) },
    },
  });
  if (!session?.storageStateEncryptedRef?.startsWith("vault:")) return null;
  if (session.health !== "ok") return null;

  try {
    const blob = session.storageStateEncryptedRef.slice(6);
    const parsed = JSON.parse(decrypt(blob)) as { state?: string };
    return parsed.state ?? null;
  } catch {
    return null;
  }
}

/**
 * Save domain session state (encrypt and persist). Sets health to ok.
 */
export async function saveDomainSession(
  prisma: PrismaClient,
  userId: string,
  domain: string,
  storageState: string
): Promise<void> {
  const device = await prisma.device.findUnique({
    where: { ownerUserId: userId },
  });
  if (!device) throw new Error("Device not found; ensure device first");

  const normalizedDomain = normalizeDomain(domain);
  const encrypted = encrypt(
    JSON.stringify({ domain: normalizedDomain, state: storageState })
  );
  const ref = `vault:${encrypted}`;

  await prisma.deviceSession.upsert({
    where: {
      deviceId_domain: { deviceId: device.id, domain: normalizedDomain },
    },
    create: {
      deviceId: device.id,
      domain: normalizedDomain,
      storageStateEncryptedRef: ref,
      lastUsedAt: new Date(),
      health: "ok",
      notes: null,
    },
    update: {
      storageStateEncryptedRef: ref,
      lastUsedAt: new Date(),
      health: "ok",
      notes: null,
    },
  });
}

/**
 * Mark a domain session as needing user (2FA, CAPTCHA, etc.). Worker will surface ask_user.
 */
export async function markSessionNeedsUser(
  prisma: PrismaClient,
  userId: string,
  domain: string,
  reason: string
): Promise<void> {
  await setSessionHealth(prisma, userId, domain, "needs_user", reason);
}

/**
 * Mark a domain session as expired (e.g. login required again).
 */
export async function markSessionExpired(
  prisma: PrismaClient,
  userId: string,
  domain: string,
  reason?: string
): Promise<void> {
  await setSessionHealth(prisma, userId, domain, "expired", reason ?? "Session expired");
}

/**
 * Mark a domain session as captcha-required (health=captcha).
 */
export async function markSessionCaptcha(
  prisma: PrismaClient,
  userId: string,
  domain: string,
  reason: string
): Promise<void> {
  await setSessionHealth(prisma, userId, domain, "captcha", reason);
}
