import type { PrismaClient } from "@prisma/client";
import { encrypt, decrypt } from "./vault";
import {
  ensureDomainSession,
  getStorageStateForDomain,
  NEEDS_USER as DEVICE_NEEDS_USER,
} from "./device/sessionManager";

export const NO_SESSION = "NO_SESSION";
export const NEEDS_USER = DEVICE_NEEDS_USER;

export interface SessionResult {
  ok: true;
  storageState?: string;
}

export async function ensureSession(
  prisma: PrismaClient,
  userId: string,
  domain?: string
): Promise<SessionResult> {
  const normalizedDomain = domain?.trim();
  if (normalizedDomain) {
    try {
      return await ensureDomainSession(prisma, userId, normalizedDomain);
    } catch (err) {
      const e = err as Error & { code?: string };
      if (e.code === DEVICE_NEEDS_USER) (e as Error & { code?: string }).code = NEEDS_USER;
      throw e;
    }
  }
  // Legacy: single BrowserProfile (no domain)
  const profile = await prisma.browserProfile.findUnique({
    where: { userId },
  });
  if (!profile?.encryptedBlobRef?.startsWith("vault:")) {
    const e = new Error("No browser session connected") as Error & { code?: string };
    e.code = NO_SESSION;
    throw e;
  }
  try {
    decrypt(profile.encryptedBlobRef.slice(6));
  } catch {
    const e = new Error("No browser session or invalid vault") as Error & { code?: string };
    e.code = NO_SESSION;
    throw e;
  }
  return { ok: true };
}

export async function saveSession(
  prisma: PrismaClient,
  userId: string,
  domain: string,
  storageStateBase64: string
): Promise<void> {
  const encrypted = encrypt(JSON.stringify({ domain, state: storageStateBase64 }));
  const ref = `vault:${encrypted}`;
  await prisma.browserProfile.upsert({
    where: { userId },
    create: { userId, encryptedBlobRef: ref, lastUsedAt: new Date() },
    update: { encryptedBlobRef: ref, lastUsedAt: new Date() },
  });
}

export async function getStorageState(
  prisma: PrismaClient,
  userId: string,
  domain?: string
): Promise<string | null> {
  const normalizedDomain = domain?.trim();
  if (normalizedDomain) {
    return getStorageStateForDomain(prisma, userId, normalizedDomain);
  }
  const profile = await prisma.browserProfile.findUnique({
    where: { userId },
  });
  if (!profile?.encryptedBlobRef?.startsWith("vault:")) return null;
  try {
    const blob = profile.encryptedBlobRef.slice(6);
    const parsed = JSON.parse(decrypt(blob)) as { state?: string };
    return parsed.state ?? null;
  } catch {
    return null;
  }
}
