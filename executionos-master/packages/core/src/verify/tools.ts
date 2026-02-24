import { z } from "zod";
import type { ToolDef } from "../tools/types";
import type { ToolContext } from "../tools/types";

interface SnapshotMeta {
  url: string;
  title: string;
  textSample: string;
  domSample?: string;
  detectedBlockers?: { captcha: boolean; loginRequired: boolean; rateLimited: boolean; blocked: boolean; signals: string[] };
}

async function getLatestPageSnapshotEvidence(ctx: ToolContext): Promise<SnapshotMeta | null> {
  const ev = await ctx.prisma.evidence.findFirst({
    where: {
      type: "page_snapshot",
      nodeId: { not: null },
      node: { taskRunId: ctx.runId },
    },
    orderBy: { createdAt: "desc" },
    select: { metadata: true },
  });
  if (!ev?.metadata || typeof ev.metadata !== "object") return null;
  const m = ev.metadata as Record<string, unknown>;
  return {
    url: (m.url as string) ?? "",
    title: (m.title as string) ?? "",
    textSample: (m.textSample as string) ?? "",
    domSample: m.domSample as string | undefined,
    detectedBlockers: m.detectedBlockers as SnapshotMeta["detectedBlockers"],
  };
}

const pageContainsInput = z.object({
  text: z.string().optional(),
  expected: z.string().optional(),
  regex: z.string().optional(),
  caseInsensitive: z.boolean().optional().default(true),
});
export const verifyPageContainsTool: ToolDef = {
  name: "verify.page_contains",
  description: "Verify page contains expected text using latest page_snapshot evidence",
  inputSchema: pageContainsInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof pageContainsInput>;
    const text = input.text ?? input.expected;
    const snapshot = await getLatestPageSnapshotEvidence(ctx);
    if (!snapshot) {
      return {
        output: { verified: false, reason: "No page_snapshot evidence found for this run" },
        evidence: [{ type: "log", uri: "verify.page_contains", metadata: { verified: false } }],
      };
    }
    const haystack = input.caseInsensitive ? snapshot.textSample.toLowerCase() : snapshot.textSample;
    if (input.regex) {
      const re = new RegExp(input.regex, input.caseInsensitive ? "i" : "");
      const verified = re.test(snapshot.textSample);
      return {
        output: { verified, reason: verified ? "Regex matched" : "Regex did not match" },
        evidence: [{ type: "log", uri: "verify.page_contains", metadata: { verified } }],
      };
    }
    if (text) {
      const needle = input.caseInsensitive ? text.toLowerCase() : text;
      const verified = haystack.includes(needle);
      return {
        output: { verified, reason: verified ? "Text found" : `Text not found: ${text.slice(0, 50)}` },
        evidence: [{ type: "log", uri: "verify.page_contains", metadata: { verified } }],
      };
    }
    return {
      output: { verified: false, reason: "Provide text, expected, or regex" },
      evidence: [{ type: "log", uri: "verify.page_contains", metadata: { verified: false } }],
    };
  },
};

const urlMatchesInput = z.object({
  includes: z.string().optional(),
  regex: z.string().optional(),
});
export const verifyUrlMatchesTool: ToolDef = {
  name: "verify.url_matches",
  description: "Verify current URL matches includes or regex from latest snapshot",
  inputSchema: urlMatchesInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof urlMatchesInput>;
    const snapshot = await getLatestPageSnapshotEvidence(ctx);
    if (!snapshot) {
      return {
        output: { verified: false, reason: "No page_snapshot evidence found" },
        evidence: [{ type: "log", uri: "verify.url_matches", metadata: { verified: false } }],
      };
    }
    if (input.includes) {
      const verified = snapshot.url.includes(input.includes);
      return {
        output: { verified, reason: verified ? "URL includes substring" : "URL does not include substring" },
        evidence: [{ type: "log", uri: "verify.url_matches", metadata: { verified } }],
      };
    }
    if (input.regex) {
      const re = new RegExp(input.regex);
      const verified = re.test(snapshot.url);
      return {
        output: { verified, reason: verified ? "URL matched regex" : "URL did not match regex" },
        evidence: [{ type: "log", uri: "verify.url_matches", metadata: { verified } }],
      };
    }
    return {
      output: { verified: false, reason: "Provide includes or regex" },
      evidence: [{ type: "log", uri: "verify.url_matches", metadata: { verified: false } }],
    };
  },
};

const elementPresentInput = z.object({
  selector: z.string().optional(),
  text: z.string().optional(),
});
export const verifyElementPresentTool: ToolDef = {
  name: "verify.element_present",
  description: "Verify element present via selector or text in domSample/textSample",
  inputSchema: elementPresentInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof elementPresentInput>;
    const snapshot = await getLatestPageSnapshotEvidence(ctx);
    if (!snapshot) {
      return {
        output: { verified: false, reason: "No page_snapshot evidence found" },
        evidence: [{ type: "log", uri: "verify.element_present", metadata: { verified: false } }],
      };
    }
    if (input.text) {
      const verified = snapshot.textSample.includes(input.text) || (snapshot.domSample?.includes(input.text) ?? false);
      return {
        output: { verified, reason: verified ? "Text found in page" : "Text not found" },
        evidence: [{ type: "log", uri: "verify.element_present", metadata: { verified } }],
      };
    }
    if (input.selector) {
      const simpleMatch = snapshot.domSample
        ? (input.selector.includes("id=") && snapshot.domSample.includes(input.selector)) ||
          (input.selector.startsWith(".") && snapshot.domSample.includes(`class="${input.selector.slice(1)}"`)) ||
          (input.selector.startsWith("#") && snapshot.domSample.includes(`id="${input.selector.slice(1)}"`)) ||
          snapshot.domSample.includes(input.selector)
        : false;
      return {
        output: { verified: simpleMatch, reason: simpleMatch ? "Selector found in DOM sample" : "Selector not found in DOM sample" },
        evidence: [{ type: "log", uri: "verify.element_present", metadata: { verified: simpleMatch } }],
      };
    }
    return {
      output: { verified: false, reason: "Provide selector or text" },
      evidence: [{ type: "log", uri: "verify.element_present", metadata: { verified: false } }],
    };
  },
};

const noBlockersInput = z.object({ allowLoginRequired: z.boolean().optional().default(false) });
export const verifyNoBlockersTool: ToolDef = {
  name: "verify.no_blockers",
  description: "Verify latest page_snapshot has no blockers (captcha/login/rate limit)",
  inputSchema: noBlockersInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof noBlockersInput>;
    const snapshot = await getLatestPageSnapshotEvidence(ctx);
    if (!snapshot) {
      return {
        output: { verified: false, reason: "No page_snapshot evidence found" },
        evidence: [{ type: "log", uri: "verify.no_blockers", metadata: { verified: false } }],
      };
    }
    const b = snapshot.detectedBlockers;
    if (!b) {
      return { output: { verified: true, reason: "No blocker signals in snapshot" }, evidence: [{ type: "log", uri: "verify.no_blockers", metadata: { verified: true } }] };
    }
    const hasBlock = b.captcha || b.rateLimited || (b.loginRequired && !input.allowLoginRequired);
    const verified = !hasBlock;
    return {
      output: { verified, reason: verified ? "No blockers detected" : `Blockers: ${b.signals?.join(", ") ?? "unknown"}` },
      evidence: [{ type: "log", uri: "verify.no_blockers", metadata: { verified } }],
    };
  },
};

const confirmationPatternInput = z.object({ patterns: z.array(z.string()) });
export const verifyConfirmationPatternTool: ToolDef = {
  name: "verify.confirmation_pattern",
  description: "Verify page text matches one of the confirmation patterns",
  inputSchema: confirmationPatternInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof confirmationPatternInput>;
    const snapshot = await getLatestPageSnapshotEvidence(ctx);
    if (!snapshot) {
      return {
        output: { verified: false, matched: null, reason: "No page_snapshot evidence found" },
        evidence: [{ type: "log", uri: "verify.confirmation_pattern", metadata: { verified: false } }],
      };
    }
    const haystack = snapshot.textSample + " " + (snapshot.domSample ?? "");
    let matched: string | null = null;
    for (const p of input.patterns) {
      if (haystack.toLowerCase().includes(p.toLowerCase())) {
        matched = p;
        break;
      }
    }
    const verified = matched !== null;
    return {
      output: { verified, matched, reason: verified ? `Matched: ${matched}` : "No pattern matched" },
      evidence: [{ type: "log", uri: "verify.confirmation_pattern", metadata: { verified, matched } }],
    };
  },
};

const urlAndTextInput = z.object({ urlIncludes: z.string(), text: z.string() });
export const verifyUrlAndTextTool: ToolDef = {
  name: "verify.url_and_text",
  description: "Verify both URL and page text match (composite)",
  inputSchema: urlAndTextInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof urlAndTextInput>;
    const snapshot = await getLatestPageSnapshotEvidence(ctx);
    if (!snapshot) {
      return {
        output: { verified: false, reason: "No page_snapshot evidence found" },
        evidence: [{ type: "log", uri: "verify.url_and_text", metadata: { verified: false } }],
      };
    }
    const urlOk = snapshot.url.includes(input.urlIncludes);
    const textOk = snapshot.textSample.toLowerCase().includes(input.text.toLowerCase()) || (snapshot.domSample?.toLowerCase().includes(input.text.toLowerCase()) ?? false);
    const verified = urlOk && textOk;
    return {
      output: { verified, reason: verified ? "URL and text matched" : `urlMatch=${urlOk} textMatch=${textOk}` },
      evidence: [{ type: "log", uri: "verify.url_and_text", metadata: { verified } }],
    };
  },
};

export const verifyEmailReceivedTool: ToolDef = {
  name: "verify.email_received",
  description: "Verify email received (connector-based); returns verified true/false with reason",
  inputSchema: z.object({}).default({}),
  execute: async () => ({
    output: { verified: false, reason: "Email verification requires connector; not yet implemented" },
    evidence: [{ type: "log", uri: "verify.email_received", metadata: { verified: false } }],
  }),
};

export const verifyCalendarEventExistsTool: ToolDef = {
  name: "verify.calendar_event_exists",
  description: "Verify calendar event exists (connector-based)",
  inputSchema: z.object({}).default({}),
  execute: async () => ({
    output: { verified: false, reason: "Calendar verification requires connector; not yet implemented" },
    evidence: [{ type: "log", uri: "verify.calendar_event_exists", metadata: { verified: false } }],
  }),
};

export const verifyTransactionStatusTool: ToolDef = {
  name: "verify.transaction_status",
  description: "Verify transaction status",
  inputSchema: z.object({}).default({}),
  execute: async () => ({
    output: { verified: false, reason: "Transaction verification not yet implemented" },
    evidence: [{ type: "log", uri: "verify.transaction_status", metadata: { verified: false } }],
  }),
};

export const verifyEmailSentTool: ToolDef = {
  name: "verify.email_sent",
  description: "Verify email was sent",
  inputSchema: z.object({}).default({}),
  execute: async () => ({
    output: { verified: false, reason: "Email sent verification requires connector" },
    evidence: [{ type: "log", uri: "verify.email_sent", metadata: { verified: false } }],
  }),
};
