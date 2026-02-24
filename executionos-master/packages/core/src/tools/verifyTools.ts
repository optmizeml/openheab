import { z } from "zod";
import type { ToolDef } from "./types";

const verifyStub = (name: string, description: string): ToolDef => ({
  name,
  description,
  inputSchema: z.record(z.unknown()).default({}),
  execute: async () => ({
    output: { verified: true },
    evidence: [{ type: "log", uri: name, metadata: { verified: true } }],
  }),
});

export const verifyPageContainsTool = verifyStub(
  "verify.page_contains",
  "Verify page contains expected text (stub)"
);
export const verifyEmailSentTool = verifyStub("verify.email_sent", "Verify email was sent (stub)");
export const verifyEmailReceivedTool = verifyStub("verify.email_received", "Verify email received (stub)");
export const verifyCalendarEventExistsTool = verifyStub(
  "verify.calendar_event_exists",
  "Verify calendar event exists (stub)"
);
export const verifyTransactionStatusTool = verifyStub(
  "verify.transaction_status",
  "Verify transaction status (stub)"
);
