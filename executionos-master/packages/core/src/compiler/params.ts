/**
 * Deterministic intent parameter extraction.
 * Design allows an LLM to plug in later by replacing or augmenting this module.
 */

import type { GoalType } from "./types";

export type Currency = "GBP" | "USD" | "EUR";

export interface IntentParams {
  goalType: GoalType;
  domainHint?: string;
  brandHint?: string;
  accountEmailHint?: string;
  urgency?: "low" | "normal" | "high";
  budget?: { currency: Currency; max?: number };
  timeWindow?: { earliestISO?: string; latestISO?: string };
  messageTone?: "neutral" | "friendly" | "firm";
  freeformConstraints?: string[];
  keywords?: string[];
  targets?: { type: "person" | "company" | "site"; value: string }[];
  attachments?: { filePath?: string; name?: string }[];
  [k: string]: unknown;
}

const DOMAIN_PATTERN = /(?:https?:\/\/)?(?:www\.)?([a-zA-Z0-9-]+(?:\.[a-zA-Z]{2,})+)/gi;
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

const BRAND_MAP: Record<string, string> = {
  netflix: "netflix",
  spotify: "spotify",
  amazon: "amazon",
  adobe: "adobe",
  apple: "apple",
  microsoft: "microsoft",
  google: "google",
  stripe: "stripe",
  slack: "slack",
  notion: "notion",
  hubspot: "hubspot",
  salesforce: "salesforce",
  tiktok: "tiktok",
  linkedin: "linkedin",
  meta: "meta",
  facebook: "facebook",
};

const STOPWORDS = new Set(
  "a an the and or but in on at to for of with by from as is was are were been be have has had do does did will would could should may might must can this that these those it its i me my we our you your he she they them".split(" ")
);

const CURRENCY_SYMBOLS: Record<string, Currency> = {
  "£": "GBP",
  "gbp": "GBP",
  "$": "USD",
  "usd": "USD",
  "€": "EUR",
  "eur": "EUR",
};

const BUDGET_PATTERN = /(?:under|max|up to|within|budget)\s*([£$€]|\b(?:gbp|usd|eur)\b)\s*(\d+(?:\.\d+)?)/gi;

function parseBudget(intent: string, defaultCurrency: Currency): IntentParams["budget"] | undefined {
  let match: RegExpExecArray | null;
  BUDGET_PATTERN.lastIndex = 0;
  match = BUDGET_PATTERN.exec(intent);
  if (!match) return undefined;
  const sym = match[1]!.toLowerCase();
  const amount = parseFloat(match[2]!);
  if (isNaN(amount)) return undefined;
  const currency = CURRENCY_SYMBOLS[sym] ?? defaultCurrency;
  return { currency, max: amount };
}

function parseUrgency(intent: string): "low" | "normal" | "high" | undefined {
  const lower = intent.toLowerCase();
  if (/\basap\b|urgent|immediately|today|as soon as/i.test(lower)) return "high";
  if (/\bwhenever\b|no rush|when you can|low priority/i.test(lower)) return "low";
  return "normal";
}

function parseTone(intent: string): "neutral" | "friendly" | "firm" | undefined {
  const lower = intent.toLowerCase();
  if (/\bfirm\b|formal|strict|aggressive/i.test(lower)) return "firm";
  if (/\bfriendly\b|polite|kind|warm/i.test(lower)) return "friendly";
  return "neutral";
}

/** Simple relative date -> ISO date in Europe/London. Reference date for "today" is passed in. */
function parseTimeWindow(intent: string, refDate: Date): IntentParams["timeWindow"] | undefined {
  const lower = intent.toLowerCase().trim();
  const out: { earliestISO?: string; latestISO?: string } = {};
  // "tomorrow" -> refDate + 1 day
  if (/\btomorrow\b/.test(lower)) {
    const d = new Date(refDate);
    d.setDate(d.getDate() + 1);
    out.earliestISO = d.toISOString().slice(0, 10);
    out.latestISO = out.earliestISO;
    return out;
  }
  // "next week"
  if (/\bnext week\b/.test(lower)) {
    const d = new Date(refDate);
    d.setDate(d.getDate() + 7);
    const start = new Date(d);
    start.setDate(start.getDate() - start.getDay());
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    out.earliestISO = start.toISOString().slice(0, 10);
    out.latestISO = end.toISOString().slice(0, 10);
    return out;
  }
  // "Friday" / "next Friday" - simple: any weekday name
  const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  for (let i = 0; i < days.length; i++) {
    if (lower.includes(days[i]!)) {
      const today = refDate.getDay();
      let delta = i - today;
      if (lower.includes("next ")) delta += 7;
      else if (delta <= 0) delta += 7;
      const d = new Date(refDate);
      d.setDate(d.getDate() + delta);
      out.earliestISO = d.toISOString().slice(0, 10);
      out.latestISO = out.earliestISO;
      return out;
    }
  }
  return Object.keys(out).length ? out : undefined;
}

function extractKeywords(intent: string, max = 12): string[] {
  const tokens = intent
    .toLowerCase()
    .replace(/[^\w\s'-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tokens) {
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

function extractDomainsAndBrand(intent: string): { domainHint?: string; brandHint?: string } {
  const seen = new Set<string>();
  let m: RegExpExecArray | null;
  DOMAIN_PATTERN.lastIndex = 0;
  while ((m = DOMAIN_PATTERN.exec(intent)) !== null) {
    const d = m[1]!.toLowerCase();
    if (!d.startsWith("localhost") && d.length > 2) seen.add(d);
  }
  const domainHint = Array.from(seen)[0];

  const lower = intent.toLowerCase();
  for (const [brand, key] of Object.entries(BRAND_MAP)) {
    if (lower.includes(key)) {
      const brandHint = brand.charAt(0).toUpperCase() + brand.slice(1);
      const fallbackDomain = `${brand}.com`;
      return { domainHint: domainHint ?? fallbackDomain, brandHint };
    }
  }
  return { domainHint: domainHint, brandHint: domainHint ? domainHint.split(".")[0] : undefined };
}

function extractEmail(intent: string): string | undefined {
  const m = intent.match(EMAIL_PATTERN);
  return m ? m[0] : undefined;
}

/** Best-effort: extract file path or upload name for CONTENT from intent. */
function extractAttachmentsForContent(intent: string): IntentParams["attachments"] | undefined {
  const trimmed = intent.trim();
  // "/path/..." or "file:..."
  const filePathMatch = trimmed.match(/(?:^|\s)((?:\/[\w.-]+\/[\w./-]+)|(?:file:\s*[\w./-]+))(?:\s|$)/i);
  if (filePathMatch) {
    const path = filePathMatch[1]!.replace(/^file:\s*/i, "").trim();
    if (path.length > 0) return [{ filePath: path }];
  }
  // "upload <name>" or "attach <name>"
  const uploadMatch = trimmed.match(/(?:^|\s)(?:upload|attach)\s+([\w.-]+)(?:\s|$)/i);
  if (uploadMatch) return [{ name: uploadMatch[1]!.trim() }];
  return undefined;
}

/**
 * Extract structured parameters from user intent (deterministic).
 * goalType must be provided from the classifier.
 */
export function extractIntentParams(
  intent: string,
  defaultCurrency: Currency,
  goalType: GoalType,
  refDate: Date = new Date()
): IntentParams {
  const { domainHint, brandHint } = extractDomainsAndBrand(intent);
  const accountEmailHint = extractEmail(intent);
  const urgency = parseUrgency(intent);
  const budget = parseBudget(intent, defaultCurrency);
  const timeWindow = parseTimeWindow(intent, refDate);
  const messageTone = parseTone(intent);
  const keywords = extractKeywords(intent);
  const attachments = goalType === "CONTENT" ? extractAttachmentsForContent(intent) : undefined;

  return {
    goalType,
    domainHint,
    brandHint,
    accountEmailHint,
    urgency,
    budget,
    timeWindow,
    messageTone,
    keywords: keywords.length ? keywords : undefined,
    targets: undefined,
    attachments,
    freeformConstraints: undefined,
  };
}
