import type { PrismaClient } from "@prisma/client";
import { taskGraphSchema, type TaskGraphDef, type GraphNode } from "../graph/schemas";
import { classifyGoalType } from "./classifier";
import { extractIntentParams } from "./params";
import { getTemplateForGoal } from "./templates";
import type { CompilerContext, IntentCompilerInput, IntentCompilerOutput } from "./types";
import { getDomainReliabilityTier } from "../reliability/domainReliability";

/**
 * Compile free-text intent into a DAG (TaskGraphDef).
 * - Classifies goal type, extracts params (brand, domain, urgency, etc.).
 * - If prisma provided, looks up SitePlaybook for domain+goalType and uses it as primary path when available.
 * - Otherwise applies goal template and substitutes {{brand}}, {{domain}}, {{accountEmail}}, {{accountUrl}}.
 * - Injects ask_user for domain when missing; ask_user for session if browser required but not available.
 */
export async function compileIntent(
  input: IntentCompilerInput,
  prisma?: PrismaClient
): Promise<IntentCompilerOutput> {
  const { intent, ctx } = input;
  const classified = classifyGoalType(intent);
  const params = extractIntentParams(intent, ctx.regionCurrency ?? "GBP", classified.goalType);
  const domain = params.domainHint ?? classified.domains[0] ?? "default";
  let nodes: GraphNode[];

  if (prisma) {
    const skill = await prisma.skill.findFirst({
      where: { domain, goalType: classified.goalType },
      orderBy: { version: "desc" },
    });
    if (skill?.skillJson && typeof skill.skillJson === "object") {
      const pb = skill.skillJson as {
        successfulNodeSequence?: string[];
        tools?: string[];
        toolInputsRedacted?: Record<string, unknown>[];
      };
      const seq = pb.successfulNodeSequence ?? [];
      const tools = pb.tools ?? [];
      const inputs = pb.toolInputsRedacted ?? [];
      if (seq.length > 0) {
        nodes = seq.map((id, i) => ({
          id,
          type: inferNodeType(tools[i] ?? "noop"),
          title: id,
          dependsOn: i === 0 ? [] : [seq[i - 1] as string],
          tool: tools[i] ?? "noop",
          toolInput: inputs[i] ?? {},
        })) as GraphNode[];
        const graph: TaskGraphDef = { nodes, edges: buildEdges(nodes) };
        const validated = taskGraphSchema.parse(graph);
        return { graph: validated, goalType: classified.goalType, domains: classified.domains, params };
      }
    }
    // Learning feedback loop: prefer stable playbooks over unstable ones
    const domainTier = await getDomainReliabilityTier(prisma, domain).catch(() => "good" as const);
    const playbook = await prisma.sitePlaybook.findFirst({
      where: { domain, goalType: classified.goalType },
      orderBy: [
        { successRate: "desc" },
        { lastUsedAt: "desc" },
      ],
    });
    // Skip unstable playbooks if domain is unstable (prefer template)
    if (playbook?.playbookJson && typeof playbook.playbookJson === "object" && domainTier !== "unstable") {
      const pb = playbook.playbookJson as {
        successfulNodeSequence?: string[];
        tools?: string[];
        toolInputsRedacted?: Record<string, unknown>[];
      };
      const seq = pb.successfulNodeSequence ?? [];
      const tools = pb.tools ?? [];
      const inputs = pb.toolInputsRedacted ?? [];
      if (seq.length > 0) {
        nodes = seq.map((id, i) => ({
          id,
          type: inferNodeType(tools[i] ?? "noop"),
          title: id,
          dependsOn: i === 0 ? [] : [seq[i - 1] as string],
          tool: tools[i] ?? "noop",
          toolInput: inputs[i] ?? {},
        })) as GraphNode[];
        const graph: TaskGraphDef = { nodes, edges: buildEdges(nodes) };
        const validated = taskGraphSchema.parse(graph);
        return { graph: validated, goalType: classified.goalType, domains: classified.domains, params };
      }
    }
  }

  nodes = getTemplateForGoal(classified.goalType, intent, params);
  nodes = substituteParams(nodes, params, domain);
  if (classified.requiresBrowser && domain === "default") {
    nodes = injectAskUserForDomain(nodes, intent);
  }
  if (classified.requiresBrowser && domain !== "default" && classified.goalType !== "AUTH_LOGIN") {
    nodes = injectAuthPrerequisite(nodes, domain, intent);
  }
  if (classified.requiresBrowser && domain === "default" && !ctx.browserAvailable) {
    nodes = injectAskUserForSession(nodes, intent, domain);
  }
  const graph: TaskGraphDef = { nodes, edges: buildEdges(nodes) };
  const validated = taskGraphSchema.parse(graph);
  return { graph: validated, goalType: classified.goalType, domains: [domain, ...classified.domains.filter((d) => d !== domain)], params };
}

function substituteParams(
  nodes: GraphNode[],
  params: { domainHint?: string; brandHint?: string; accountEmailHint?: string; keywords?: string[] },
  domain: string
): GraphNode[] {
  const accountUrl = domain && domain !== "default" ? `https://www.${domain}` : "https://example.com";
  const brand = params.brandHint ?? (domain && domain !== "default" ? domain : "site");
  const domainVal = params.domainHint ?? (domain !== "default" ? domain : "");
  const accountEmail = params.accountEmailHint ?? "";
  const hints = params.keywords ?? [];

  return nodes.map((n) => {
    const ti = (n.toolInput as Record<string, unknown> | undefined) ?? {};
    const next: Record<string, unknown> = { ...ti };
    if (typeof ti.url === "string") {
      next.url = (ti.url as string)
        .replace(/\{\{accountUrl\}\}/g, accountUrl)
        .replace(/\{\{domain\}\}/g, domainVal);
    }
    if (typeof ti.query === "string") {
      next.query = (ti.query as string)
        .replace(/\{\{brand\}\}/g, brand)
        .replace(/\{\{domain\}\}/g, domainVal);
    }
    if (hints.length > 0 && (n.tool === "browser.navigateToSection" || (ti.hints as unknown) !== undefined)) {
      next.hints = hints.slice(0, 8);
    }
    if (domain === "default" && n.tool === "browser.ensureSession") {
      next.domain = "__prev:domain";
    }
    return { ...n, toolInput: next };
  });
}

function injectAskUserForDomain(nodes: GraphNode[], intent: string): GraphNode[] {
  const askNode: GraphNode = {
    id: "n-ask-domain",
    type: "ask_user",
    title: "Which website or account?",
    dependsOn: [],
    input: {
      title: "Which website/account is this for?",
      reason: "Please specify the site or account (e.g. netflix.com, Adobe).",
      intent,
      requiredUserAction: "provide_domain" as const,
      expected: {
        fields: [
          { key: "domain", label: "Website or account", type: "text", required: true },
        ],
      },
    },
    tool: "noop",
    toolInput: {},
  };
  const rest = nodes.map((n) => {
    let next = n;
    if (n.dependsOn && n.dependsOn.length === 0 && n.type !== "summarize") {
      next = { ...n, dependsOn: [askNode.id] as string[] };
    }
    if (next.dependsOn?.includes(askNode.id) && next.toolInput && typeof (next.toolInput as Record<string, unknown>).url === "string") {
      next = { ...next, toolInput: { ...(next.toolInput as object), url: "__prev:accountUrl" } as Record<string, unknown> };
    }
    return next;
  });
  return [askNode, ...rest];
}

function inferNodeType(tool: string): GraphNode["type"] {
  if (tool.startsWith("verify.")) return "verify";
  if (tool.startsWith("browser.")) return "browse";
  if (tool === "noop") return "summarize";
  if (tool.includes("email")) return "communicate";
  return "browse";
}

const AUTH_ASK_ID = "n-ask-connect";
const AUTH_ENSURE_ID = "n-auth-ensure";
const AUTH_VERIFY_ID = "n-auth-verify";

function injectAuthPrerequisite(nodes: GraphNode[], domain: string, intent: string): GraphNode[] {
  const askNode: GraphNode = {
    id: AUTH_ASK_ID,
    type: "ask_user",
    title: "Connect browser session",
    dependsOn: [],
    input: {
      title: `Open ExecutionOS Device and log in to ${domain}`,
      reason: "This task needs a logged-in browser session for this site.",
      intent,
      domain,
      instructionsMarkdown: "1. Click **Connect session** below.\n2. Log in to the site in the browser that opens.\n3. When you're logged in, return here and click **I've done it** to continue.",
      requiredUserAction: "login" as const,
      expected: { fields: [{ key: "domain", label: "Website (optional override)", type: "text", required: false }] },
    },
    tool: "noop",
    toolInput: {},
  };
  const ensureNode: GraphNode = {
    id: AUTH_ENSURE_ID,
    type: "browse",
    title: "Ensure session",
    dependsOn: [AUTH_ASK_ID],
    input: {},
    tool: "browser.ensureSession",
    toolInput: { domain },
  };
  const verifyNode: GraphNode = {
    id: AUTH_VERIFY_ID,
    type: "verify",
    title: "Verify no blockers",
    dependsOn: [AUTH_ENSURE_ID],
    input: {},
    tool: "verify.no_blockers",
    toolInput: { allowLoginRequired: false },
  };
  const rest = nodes.map((n) => {
    if (n.id === AUTH_ASK_ID || n.id === AUTH_ENSURE_ID || n.id === AUTH_VERIFY_ID) return n;
    if (n.dependsOn && n.dependsOn.length === 0) {
      return { ...n, dependsOn: [AUTH_VERIFY_ID] as string[] };
    }
    return n;
  });
  return [askNode, ensureNode, verifyNode, ...rest];
}

function injectAskUserForSession(nodes: GraphNode[], intent: string, domain: string): GraphNode[] {
  const askNode: GraphNode = {
    id: "n-ask-session",
    type: "ask_user",
    title: "Connect browser session",
    dependsOn: [],
    input: {
      title: "Connect browser session",
      reason: "This task needs browser access. Connect a session for the site.",
      intent,
      domain: domain !== "default" ? domain : undefined,
      instructionsMarkdown: `1. Click **Connect session** below.\n2. A browser window will open — log in to the site there.\n3. When you're logged in, return here and click **I've done it** to continue.`,
      requiredUserAction: "login" as const,
      continueAction: { enqueueRunnable: true },
    },
    tool: "noop",
    toolInput: {},
  };
  const rest = nodes.map((n) => {
    if (n.dependsOn && n.dependsOn.length === 0 && n.type !== "summarize") {
      return { ...n, dependsOn: [askNode.id] as string[] };
    }
    return n;
  });
  return [askNode, ...rest];
}

function buildEdges(nodes: GraphNode[]): { from: string; to: string }[] {
  const edges: { from: string; to: string }[] = [];
  for (const n of nodes) {
    const deps = n.dependsOn ?? [];
    for (const from of deps) {
      edges.push({ from, to: n.id });
    }
  }
  return edges;
}

export { classifyGoalType } from "./classifier";
export { extractIntentParams } from "./params";
export { getTemplateForGoal } from "./templates";
export type { CompilerContext, ClassifierResult, GoalType, IntentCompilerInput, IntentCompilerOutput } from "./types";
