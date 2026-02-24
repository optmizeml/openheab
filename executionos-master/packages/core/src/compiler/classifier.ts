import type { GoalType } from "./types";
import type { ClassifierResult } from "./types";

const DOMAIN_PATTERN = /(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+(?:\.[a-zA-Z]{2,})+)/gi;
const BRAND_KEYWORDS: Record<string, string[]> = {
  netflix: ["netflix"],
  spotify: ["spotify"],
  amazon: ["amazon"],
  google: ["google", "gmail", "youtube"],
  microsoft: ["microsoft", "outlook", "linkedin"],
  apple: ["apple", "icloud"],
  stripe: ["stripe"],
  slack: ["slack"],
  notion: ["notion"],
  hubspot: ["hubspot"],
  salesforce: ["salesforce"],
};

function extractDomains(intent: string): string[] {
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  DOMAIN_PATTERN.lastIndex = 0;
  while ((m = DOMAIN_PATTERN.exec(intent)) !== null) {
    const domain = m[1]!.toLowerCase();
    if (!domain.startsWith("localhost") && domain.length > 2) seen.add(domain);
  }
  for (const [brand, keywords] of Object.entries(BRAND_KEYWORDS)) {
    const lower = intent.toLowerCase();
    if (keywords.some((k) => lower.includes(k))) seen.add(brand);
  }
  return Array.from(seen);
}

const AUTH_LOGIN_KEYWORDS = ["connect", "log in", "login", "sign in", "access my account", "connect my account", "link account"];

const GOAL_PATTERNS: { type: GoalType; keywords: string[] }[] = [
  {
    type: "AUTH_LOGIN",
    keywords: AUTH_LOGIN_KEYWORDS,
  },
  {
    type: "RESEARCH",
    keywords: ["research", "find out", "look up", "summarize", "compare", "what is", "how does", "gather info", "citations", "sources"],
  },
  {
    type: "FORM",
    keywords: ["fill form", "fill out", "submit form", "register", "sign up", "apply", "application", "form"],
  },
  {
    type: "COMMUNICATION",
    keywords: ["email", "send email", "reply", "replies", "follow up", "outreach", "message", "dm", "contact", "notify"],
  },
  {
    type: "SCHEDULING",
    keywords: ["book", "meeting", "schedule", "calendar", "appointment", "reschedule", "cancel meeting", "availability"],
  },
  {
    type: "COMMERCE",
    keywords: ["cancel subscription", "unsubscribe", "refund", "order", "purchase", "buy", "checkout", "subscription", "renew"],
  },
  {
    type: "SUPPORT",
    keywords: ["support", "ticket", "help", "complaint", "issue", "contact support", "open ticket", "follow up ticket"],
  },
  {
    type: "CONTENT",
    keywords: ["post", "publish", "upload", "listing", "share", "schedule post", "social media", "linkedin post", "tweet"],
  },
  {
    type: "FINANCE_OPS",
    keywords: ["invoice", "payment", "reconcile", "chase payment", "recover", "pay", "billing"],
  },
  {
    type: "LEAD_GEN",
    keywords: ["lead", "prospects", "find leads", "enrich", "outreach", "cold email", "reply", "replies", "book meetings from"],
  },
];

export function classifyGoalType(intent: string): ClassifierResult {
  const lower = intent.toLowerCase().trim();
  const domains = extractDomains(intent);

  let best: GoalType = "RESEARCH";
  let bestScore = 0;
  for (const { type, keywords } of GOAL_PATTERNS) {
    const score = keywords.filter((k) => lower.includes(k)).length;
    if (score > bestScore) {
      bestScore = score;
      best = type;
    }
  }

  const requiresGoogle =
    best === "COMMUNICATION" ||
    best === "SCHEDULING" ||
    best === "LEAD_GEN" ||
    lower.includes("gmail") ||
    lower.includes("calendar");
  const requiresBrowser =
    best === "AUTH_LOGIN" ||
    best === "FORM" ||
    best === "COMMERCE" ||
    best === "SUPPORT" ||
    best === "CONTENT" ||
    domains.length > 0 ||
    lower.includes("website") ||
    lower.includes("site");

  return {
    goalType: best,
    domains,
    requiresBrowser,
    requiresGoogle,
  };
}
