import type { PrismaClient } from "@prisma/client";
import { google } from "googleapis";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

export interface GoogleTokens {
  accessToken: string;
  refreshToken: string | null;
  expiryDate: number | null;
}

/**
 * Load Google OAuth tokens from Prisma Account (provider = "google") and refresh if expired.
 */
export async function getGoogleOAuth2Client(
  prisma: PrismaClient,
  userId: string
): Promise<{ oauth2Client: InstanceType<typeof google.auth.OAuth2>; tokens: GoogleTokens }> {
  const acc = await prisma.account.findFirst({
    where: { userId, provider: "google" },
  });
  if (!acc?.access_token) {
    throw new Error("Google account not connected or missing access_token");
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI ?? "http://localhost:3000/api/auth/callback/google"
  );

  let accessToken = acc.access_token;
  let refreshToken = acc.refresh_token;
  let expiresAt = acc.expires_at ?? null;

  const nowSec = Math.floor(Date.now() / 1000);
  if (expiresAt != null && expiresAt <= nowSec + 60 && refreshToken) {
    const body = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    });
    const res = await fetch(GOOGLE_TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Token refresh failed: ${res.status} ${text}`);
    }
    const data = (await res.json()) as {
      access_token: string;
      expires_in: number;
      refresh_token?: string;
    };
    accessToken = data.access_token;
    expiresAt = nowSec + data.expires_in;
    if (data.refresh_token) refreshToken = data.refresh_token;
    await prisma.account.update({
      where: { id: acc.id },
      data: { access_token: accessToken, expires_at: expiresAt, refresh_token: refreshToken ?? undefined },
    });
  }

  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken ?? undefined,
    expiry_date: expiresAt != null ? expiresAt * 1000 : undefined,
  });

  return {
    oauth2Client,
    tokens: {
      accessToken,
      refreshToken,
      expiryDate: expiresAt != null ? expiresAt * 1000 : null,
    },
  };
}
