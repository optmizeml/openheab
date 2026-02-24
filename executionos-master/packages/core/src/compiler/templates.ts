import type { GraphNode } from "../graph/schemas";
import type { GoalType } from "./types";
import type { IntentParams } from "./params";

function node(
  id: string,
  type: GraphNode["type"],
  opts: {
    title?: string;
    dependsOn?: string[];
    tool?: string;
    toolInput?: Record<string, unknown>;
    input?: Record<string, unknown>;
    onFailure?: string[];
    fallbackOf?: string;
  } = {}
): GraphNode {
  return {
    id: `n-${id}`,
    type,
    title: opts.title,
    dependsOn: opts.dependsOn ?? [],
    input: opts.input ?? {},
    tool: opts.tool,
    toolInput: opts.toolInput ?? {},
    onFailure: opts.onFailure,
    fallbackOf: opts.fallbackOf,
  };
}

export function getTemplateForGoal(goalType: GoalType, intent: string, params?: IntentParams): GraphNode[] {
  switch (goalType) {
    case "RESEARCH":
      return [
        node("1", "research", { title: "Search", tool: "browser.search", toolInput: { query: intent } }),
        node("2", "extract", { title: "Extract", dependsOn: ["n-1"], tool: "browser.extract", toolInput: {} }),
        node("3", "verify", { title: "Verify sources", dependsOn: ["n-2"], tool: "verify.page_contains", toolInput: { expected: "content" } }),
        node("4", "summarize", { title: "Summarize", dependsOn: ["n-3"], tool: "noop", toolInput: {} }),
      ];
    case "FORM": {
      const lower = intent.toLowerCase();
      const formFields: { label: string; name: string }[] = [];
      if (/\bname\b/.test(lower)) formFields.push({ label: "Name", name: "name" });
      if (/\bemail\b/.test(lower)) formFields.push({ label: "Email", name: "email" });
      if (/\bphone\b/.test(lower)) formFields.push({ label: "Phone", name: "phone" });
      return [
        node("1", "browse", { title: "Ensure session", tool: "browser.ensureSession", toolInput: {} }),
        node("2", "browse", { title: "Navigate and fill", dependsOn: ["n-1"], tool: "browser.goto", toolInput: {} }),
        node("3", "browse", { title: "Fill form", dependsOn: ["n-2"], tool: "browser.fillForm", toolInput: { fields: formFields } }),
        node("4", "browse", { title: "Submit", dependsOn: ["n-3"], tool: "browser.click", toolInput: {} }),
        node("5", "verify", { title: "Verify submission", dependsOn: ["n-4"], tool: "verify.page_contains", toolInput: { expected: "confirmed" } }),
        node("6", "browse", { title: "Screenshot proof", dependsOn: ["n-5"], tool: "browser.screenshot", toolInput: { label: "confirmation" } }),
        node("7", "summarize", { title: "Summarize", dependsOn: ["n-6"], tool: "noop", toolInput: {} }),
      ];
    }
    case "COMMUNICATION":
      return [
        node("1", "communicate", { title: "Send email", tool: "email.send", toolInput: {} }),
        node("2", "verify", { title: "Verify sent", dependsOn: ["n-1"], tool: "verify.email_sent", toolInput: {} }),
        node("3", "summarize", { title: "Summarize", dependsOn: ["n-2"], tool: "noop", toolInput: {} }),
      ];
    case "SCHEDULING":
      return [
        node("1", "transact", { title: "Create calendar event", tool: "calendar.create", toolInput: {} }),
        node("2", "verify", { title: "Verify event", dependsOn: ["n-1"], tool: "verify.calendar_event_exists", toolInput: {} }),
        node("3", "summarize", { title: "Summarize", dependsOn: ["n-2"], tool: "noop", toolInput: {} }),
      ];
    case "COMMERCE": {
      const commerceNav = node("4", "browse", {
        title: "Navigate to section",
        dependsOn: ["n-3"],
        tool: "browser.navigateToSection",
        toolInput: { goal: "cancel_subscription", url: "__prev:url", maxHops: 4 },
        onFailure: ["n-4b"],
      });
      const commerceFallback = [
        node("4b", "browse", {
          title: "Fallback: search cancel subscription",
          dependsOn: ["n-3"],
          tool: "browser.search",
          toolInput: { query: "{{brand}} manage subscription cancel" },
          fallbackOf: "n-4",
        }),
        node("4c", "browse", {
          title: "Fallback: open result",
          dependsOn: ["n-4b"],
          tool: "browser.open",
          toolInput: { url: "__prev:firstResultUrl" },
          fallbackOf: "n-4",
        }),
        node("4d", "browse", {
          title: "Fallback: navigate to section",
          dependsOn: ["n-4c"],
          tool: "browser.navigateToSection",
          toolInput: { goal: "cancel_subscription", url: "__prev:url", maxHops: 4 },
          fallbackOf: "n-4",
        }),
      ];
      return [
        node("1", "human_approval", { title: "Approve cancellation", input: { reason: "Cancel subscription", actionSummary: "Cancel subscription" } }),
        node("2", "browse", { title: "Ensure session", dependsOn: ["n-1"], tool: "browser.ensureSession", toolInput: {} }),
        node("3", "browse", { title: "Navigate to account", dependsOn: ["n-2"], tool: "browser.goto", toolInput: { url: "{{accountUrl}}" } }),
        commerceNav,
        ...commerceFallback,
        node("5", "browse", { title: "Pre-commit snapshot", dependsOn: ["n-4"], tool: "browser.snapshot", toolInput: { label: "pre_commit" } }),
        node("6", "confirm_commit", { title: "Confirm final action", dependsOn: ["n-5"], input: { actionText: "Cancel subscription", snapshotLabel: "pre_commit" } }),
        node("7", "browse", { title: "Click cancel", dependsOn: ["n-6"], tool: "browser.clickBestMatch", toolInput: { text: "Cancel subscription", role: "button" } }),
        node("8", "verify", { title: "Verify confirmation pattern", dependsOn: ["n-7"], tool: "verify.confirmation_pattern", toolInput: { patterns: ["Cancelled", "Your subscription has been cancelled", "Confirmation number", "cancelled", "successfully cancelled"] } }),
        node("9", "verify", { title: "Verify no blockers", dependsOn: ["n-8"], tool: "verify.no_blockers", toolInput: {} }),
        node("10", "summarize", { title: "Summarize", dependsOn: ["n-9"], tool: "noop", toolInput: {} }),
      ];
    }
    case "SUPPORT": {
      const supportNav = node("3", "browse", {
        title: "Navigate to support",
        dependsOn: ["n-2"],
        tool: "browser.navigateToSection",
        toolInput: { goal: "contact_support", url: "__prev:url", maxHops: 4 },
        onFailure: ["n-3b"],
      });
      const supportFallback = [
        node("3b", "browse", {
          title: "Fallback: search contact support",
          dependsOn: ["n-2"],
          tool: "browser.search",
          toolInput: { query: "{{brand}} contact support ticket" },
          fallbackOf: "n-3",
        }),
        node("3c", "browse", {
          title: "Fallback: open result",
          dependsOn: ["n-3b"],
          tool: "browser.open",
          toolInput: { url: "__prev:firstResultUrl" },
          fallbackOf: "n-3",
        }),
        node("3d", "browse", {
          title: "Fallback: navigate to support",
          dependsOn: ["n-3c"],
          tool: "browser.navigateToSection",
          toolInput: { goal: "contact_support", url: "__prev:url", maxHops: 4 },
          fallbackOf: "n-3",
        }),
      ];
      return [
        node("1", "browse", { title: "Ensure session", tool: "browser.ensureSession", toolInput: {} }),
        node("2", "browse", { title: "Open site", dependsOn: ["n-1"], tool: "browser.goto", toolInput: { url: "{{accountUrl}}" } }),
        supportNav,
        ...supportFallback,
        node("4", "browse", { title: "Fill support form", dependsOn: ["n-3"], tool: "browser.fillForm", toolInput: { fields: [] } }),
        node("5", "browse", { title: "Submit form", dependsOn: ["n-4"], tool: "browser.clickBestMatch", toolInput: { text: "Submit", role: "button" } }),
        node("6", "wait", { title: "Wait for ticket reference", dependsOn: ["n-5"], tool: "wait.until", toolInput: { verifyTool: "verify.confirmation_pattern", verifyInput: { patterns: ["ticket", "case", "reference", "case number", "reference number"] }, pollEverySec: 5, timeoutSec: 120 } }),
        node("6b", "verify", { title: "Verify ticket created", dependsOn: ["n-6"], tool: "verify.confirmation_pattern", toolInput: { patterns: ["ticket", "case", "reference", "submitted"] } }),
        node("6c", "verify", { title: "Verify status visible", dependsOn: ["n-6"], tool: "verify.page_contains", toolInput: { expected: "status" } }),
        node("7", "summarize", { title: "Summarize", dependsOn: ["n-6b", "n-6c"], tool: "noop", toolInput: {} }),
      ];
    }
    case "CONTENT": {
      const hasFilePath = params?.attachments?.[0]?.filePath ?? params?.attachments?.[0]?.name;
      const contentNodes: GraphNode[] = [
        node("1", "browse", { title: "Ensure session", tool: "browser.ensureSession", toolInput: {} }),
        node("2", "browse", { title: "Open site", dependsOn: ["n-1"], tool: "browser.goto", toolInput: { url: "{{accountUrl}}" } }),
        node("3", "browse", { title: "Map site", dependsOn: ["n-2"], tool: "browser.mapSite", toolInput: { url: "__prev:url" } }),
        node("4", "browse", { title: "Route to settings/upload", dependsOn: ["n-3"], tool: "browser.routeToGoal", toolInput: { goal: "settings", url: "__prev:url" } }),
        node("5", "browse", { title: "Click target", dependsOn: ["n-4"], tool: "browser.clickBestMatch", toolInput: { text: "__prev:targetText" } }),
        node("6", "browse", { title: "Upload file", dependsOn: ["n-5"], tool: "browser.uploadFile", toolInput: { labelOrPlaceholder: "file", filePath: "{{filePath}}" } }),
        node("7", "browse", { title: "Submit post", dependsOn: ["n-6"], tool: "browser.clickBestMatch", toolInput: { text: "Post", role: "button" } }),
        node("8", "verify", { title: "Verify published", dependsOn: ["n-7"], tool: "verify.confirmation_pattern", toolInput: { patterns: ["Posted", "Published", "Success"] } }),
        node("9", "summarize", { title: "Summarize", dependsOn: ["n-8"], tool: "noop", toolInput: {} }),
      ];
      if (!hasFilePath) {
        const askFile: GraphNode = {
          id: "n-ask-file",
          type: "ask_user",
          title: "Upload/choose file to post",
          dependsOn: [],
          input: {
            title: "Upload or choose a file to post",
            reason: "This task needs a file (e.g. image or video) to publish.",
            intent,
            requiredUserAction: "provide_file" as const,
            instructionsMarkdown:
              "Provide the file you want to upload (e.g. image or video). You can paste a path like `/path/to/file.mp4` or use an upload control if available.",
            expected: {
              fields: [{ key: "filePath", label: "File to upload", type: "filePath", required: true }],
            },
          },
          tool: "noop",
          toolInput: {},
        };
        const rest = contentNodes.map((n) => {
          const ti = (n.toolInput as Record<string, unknown> | undefined) ?? {};
          const needsFile = ti.filePath === "{{filePath}}" || ti.filePath === "__prev:filePath";
          const deps = (n.dependsOn ?? []) as string[];
          if (n.dependsOn && n.dependsOn.length === 0) {
            return { ...n, dependsOn: [askFile.id] as string[] };
          }
          if (needsFile) {
            const newDeps = deps.includes(askFile.id) ? deps : [...deps, askFile.id];
            return { ...n, dependsOn: newDeps, toolInput: { ...ti, filePath: "__prev:filePath" } };
          }
          return n;
        });
        return [askFile, ...rest];
      }
      return contentNodes;
    }
    case "FINANCE_OPS": {
      const financeNav = node("4", "browse", {
        title: "Navigate to billing/invoice",
        dependsOn: ["n-3"],
        tool: "browser.navigateToSection",
        toolInput: { goal: "download_invoice", url: "__prev:url", maxHops: 4 },
        onFailure: ["n-4b"],
      });
      const financeFallback = [
        node("4b", "browse", {
          title: "Fallback: search billing page",
          dependsOn: ["n-3"],
          tool: "browser.search",
          toolInput: { query: "{{brand}} download invoice billing" },
          fallbackOf: "n-4",
        }),
        node("4c", "browse", {
          title: "Fallback: open result",
          dependsOn: ["n-4b"],
          tool: "browser.open",
          toolInput: { url: "__prev:firstResultUrl" },
          fallbackOf: "n-4",
        }),
        node("4d", "browse", {
          title: "Fallback: navigate to billing",
          dependsOn: ["n-4c"],
          tool: "browser.navigateToSection",
          toolInput: { goal: "download_invoice", url: "__prev:url", maxHops: 4 },
          fallbackOf: "n-4",
        }),
      ];
      return [
        node("1", "human_approval", { title: "Approve payment action", input: { reason: "Finance operation", actionSummary: "Payment or invoice action" } }),
        node("2", "browse", { title: "Ensure session", dependsOn: ["n-1"], tool: "browser.ensureSession", toolInput: {} }),
        node("3", "browse", { title: "Navigate", dependsOn: ["n-2"], tool: "browser.goto", toolInput: { url: "{{accountUrl}}" } }),
        financeNav,
        ...financeFallback,
        node("5", "browse", { title: "Download latest", dependsOn: ["n-4"], tool: "browser.downloadLatest", toolInput: { triggerClick: "Download" } }),
        node("6", "verify", { title: "Verify download", dependsOn: ["n-5"], tool: "verify.confirmation_pattern", toolInput: { patterns: ["download", "invoice", "receipt"] } }),
        node("6b", "verify", { title: "Verify file or status", dependsOn: ["n-5"], tool: "verify.page_contains", toolInput: { expected: "invoice" } }),
        node("7", "summarize", { title: "Summarize", dependsOn: ["n-6", "n-6b"], tool: "noop", toolInput: {} }),
      ];
    }
    case "LEAD_GEN":
      return [
        node("1", "research", { title: "Search leads", tool: "browser.search", toolInput: {} }),
        node("2", "extract", { title: "Extract leads", dependsOn: ["n-1"], tool: "browser.extract", toolInput: {} }),
        node("3", "human_approval", { title: "Approve send", dependsOn: ["n-2"], input: { reason: "Send emails to leads", actionSummary: "Outreach" } }),
        node("4", "communicate", { title: "Send emails", dependsOn: ["n-3"], tool: "email.send", toolInput: {} }),
        node("5", "wait", { title: "Wait for replies", dependsOn: ["n-4"], tool: "noop", toolInput: {} }),
        node("6", "verify", { title: "Verify replies", dependsOn: ["n-5"], tool: "verify.email_received", toolInput: {} }),
        node("7", "summarize", { title: "Summarize", dependsOn: ["n-6"], tool: "noop", toolInput: {} }),
      ];
    case "AUTH_LOGIN": {
      const domainParam = params?.domainHint ?? (params as { domain?: string } | undefined)?.domain ?? "default";
      return [
        node("1", "ask_user", {
          title: "Connect browser session",
          tool: "noop",
          toolInput: {},
          input: {
            title: `Connect ${domainParam !== "default" ? domainParam : "the site"}`,
            instructionsMarkdown: "Open ExecutionOS Device and log in. When done, click I've done it.",
            domain: domainParam !== "default" ? domainParam : undefined,
            requiredUserAction: "login",
            expected: { fields: [{ key: "domain", label: "Website (if not set)", type: "text", required: false }] },
          },
        }),
        node("2", "browse", { title: "Ensure session", dependsOn: ["n-1"], tool: "browser.ensureSession", toolInput: { domain: domainParam !== "default" ? domainParam : "__prev:domain" } }),
        node("3", "verify", { title: "Verify no blockers", dependsOn: ["n-2"], tool: "verify.no_blockers", toolInput: { allowLoginRequired: false } }),
        node("4", "summarize", { title: "Connected", dependsOn: ["n-3"], tool: "noop", toolInput: {} }),
      ];
    }
    default:
      return [
        node("1", "research", { title: "Research", tool: "noop", toolInput: {} }),
        node("2", "summarize", { title: "Summarize", dependsOn: ["n-1"], tool: "noop", toolInput: {} }),
      ];
  }
}
