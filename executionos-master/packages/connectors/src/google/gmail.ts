import type { PrismaClient } from "@prisma/client";
import { google } from "googleapis";
import { getGoogleOAuth2Client } from "./googleClient";

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  snippet?: string;
  from?: string;
  subject?: string;
}

/**
 * Search Gmail messages for the user. Uses OAuth tokens from Prisma Account.
 */
export async function searchMessages(
  prisma: PrismaClient,
  userId: string,
  query: string,
  maxResults: number = 20
): Promise<GmailMessageSummary[]> {
  const { oauth2Client } = await getGoogleOAuth2Client(prisma, userId);
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });
  const res = await gmail.users.messages.list({
    userId: "me",
    q: query,
    maxResults,
  });
  const list = res.data.messages ?? [];
  const out: GmailMessageSummary[] = [];
  for (const m of list) {
    if (!m.id) continue;
    const full = await gmail.users.messages.get({ userId: "me", id: m.id });
    const headers = full.data.payload?.headers ?? [];
    const get = (name: string) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value;
    out.push({
      id: m.id,
      threadId: m.threadId ?? "",
      snippet: full.data.snippet ?? undefined,
      from: get("From") ?? undefined,
      subject: get("Subject") ?? undefined,
    });
  }
  return out;
}

/**
 * Get a single message (minimal fields).
 */
export async function getMessage(
  prisma: PrismaClient,
  userId: string,
  messageId: string
): Promise<{ id: string; snippet?: string; from?: string; subject?: string }> {
  const { oauth2Client } = await getGoogleOAuth2Client(prisma, userId);
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });
  const res = await gmail.users.messages.get({ userId: "me", id: messageId });
  const headers = res.data.payload?.headers ?? [];
  const get = (name: string) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value;
  return {
    id: res.data.id ?? messageId,
    snippet: res.data.snippet ?? undefined,
    from: get("From") ?? undefined,
    subject: get("Subject") ?? undefined,
  };
}

/**
 * Send an email via Gmail. Returns messageId.
 */
export async function sendEmail(
  prisma: PrismaClient,
  userId: string,
  to: string,
  subject: string,
  body: string
): Promise<string> {
  const { oauth2Client } = await getGoogleOAuth2Client(prisma, userId);
  const gmail = google.gmail({ version: "v1", auth: oauth2Client });
  const raw = [
    `To: ${to}`,
    `Subject: ${subject}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    body,
  ].join("\r\n");
  const encoded = Buffer.from(raw)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const res = await gmail.users.messages.send({
    userId: "me",
    requestBody: { raw: encoded },
  });
  return res.data.id ?? "";
}
