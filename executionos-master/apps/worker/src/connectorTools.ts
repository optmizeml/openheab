import { z } from "zod";
import { searchMessages, sendEmail, createEvent } from "@executionos/connectors";
import type { ToolDef } from "@executionos/core";

function registerConnectorTools(register: (t: ToolDef) => void): void {
  const emailSendSchema = z.object({ to: z.string().email(), subject: z.string(), body: z.string() });
  register({
    name: "email.send",
    description: "Send email via Gmail OAuth",
    inputSchema: emailSendSchema,
    execute: async (ctx, raw) => {
      const input = raw as z.infer<typeof emailSendSchema>;
      const messageId = await sendEmail(ctx.prisma, ctx.userId, input.to, input.subject, input.body);
      return {
        output: { messageId },
        evidence: [{ type: "email", uri: `gmail://message/${messageId}`, metadata: { messageId } }],
      };
    },
  });
  const calendarCreateSchema = z.object({
    summary: z.string(),
    start: z.string().optional(),
    end: z.string().optional(),
  });
  register({
    name: "calendar.create",
    description: "Create calendar event via Google Calendar OAuth",
    inputSchema: calendarCreateSchema,
    execute: async (ctx, raw) => {
      const input = raw as z.infer<typeof calendarCreateSchema>;
      const start = input.start ?? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const end = input.end ?? new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString();
      const eventId = await createEvent(ctx.prisma, ctx.userId, {
        summary: input.summary,
        start: { dateTime: start, timeZone: "UTC" },
        end: { dateTime: end, timeZone: "UTC" },
      });
      return {
        output: { eventId },
        evidence: [{ type: "txn", uri: `calendar://event/${eventId}`, metadata: { eventId } }],
      };
    },
  });
  const gmailSearchSchema = z.object({ query: z.string().optional(), maxResults: z.number().optional() });
  register({
    name: "gmail.search",
    description: "Search Gmail via OAuth",
    inputSchema: gmailSearchSchema,
    execute: async (ctx, raw) => {
      const input = raw as z.infer<typeof gmailSearchSchema>;
      const messages = await searchMessages(
        ctx.prisma,
        ctx.userId,
        input.query ?? "newer_than:7d",
        input.maxResults ?? 20
      );
      return {
        output: { count: messages.length, messageIds: messages.map((m) => m.id) },
        evidence: [
          {
            type: "log",
            uri: "gmail-search",
            metadata: {
              count: messages.length,
              snippets: messages.map((m) => ({ id: m.id, snippet: m.snippet, from: m.from, subject: m.subject })),
            },
          },
        ],
      };
    },
  });
  register({
    name: "browser.search",
    description: "Web search (delegates to browser or noop)",
    inputSchema: z.object({ query: z.string() }),
    execute: async (_ctx, _input) => ({
      output: { ok: true, results: [] },
      evidence: [{ type: "log", uri: "browser-search", metadata: {} }],
    }),
  });
}

export { registerConnectorTools };
