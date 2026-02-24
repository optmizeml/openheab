/**
 * Single source of truth for DeviceSession.health.
 * Spec: exact values ok | expired | needs_user | captcha.
 */
import type { PrismaClient } from "@prisma/client";

export const SESSION_HEALTH_VALUES = ["ok", "expired", "needs_user", "captcha"] as const;
export type SessionHealth = (typeof SESSION_HEALTH_VALUES)[number];

export function normalizeDomain(domain: string): string {
  const d = domain.trim().toLowerCase();
  if (!d) return "default";
  if (d.startsWith("http://")) return new URL(d).hostname;
  if (d.startsWith("https://")) return new URL(d).hostname;
  return d.replace(/^www\./, "");
}

/** Normalize legacy health values to spec enum. */
export function normalizeHealth(value: string): SessionHealth {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "needs_you" || v === "needs-user") return "needs_user";
  if (SESSION_HEALTH_VALUES.includes(v as SessionHealth)) return v as SessionHealth;
  return "needs_user";
}

/**
 * Set session health for a user's device session. Use this everywhere instead of direct DeviceSession updates.
 */
export async function setSessionHealth(
  prisma: PrismaClient,
  userId: string,
  domain: string,
  health: SessionHealth,
  notes?: string | null
): Promise<void> {
  const device = await prisma.device.findUnique({
    where: { ownerUserId: userId },
  });
  if (!device) return;

  const normalizedDomain = normalizeDomain(domain);
  const healthValue = normalizeHealth(health);
  await prisma.deviceSession.updateMany({
    where: {
      deviceId: device.id,
      domain: normalizedDomain,
    },
    data: {
      health: healthValue,
      notes: notes ?? undefined,
      lastUsedAt: new Date(),
    },
  });
}
