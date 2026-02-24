/**
 * Evidence redaction: remove or mask PII, tokens, and secrets from text and metadata
 * before persisting to DB or logs.
 */

export type EvidenceLevel = "minimal" | "standard" | "full";

export interface RedactionItem {
  type: string;
  count: number;
}

export interface RedactTextResult {
  redacted: string;
  redactions: RedactionItem[];
}

const PATTERNS: { type: string; regex: RegExp; replacement: string }[] = [
  { type: "EMAIL", regex: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, replacement: "[REDACTED_EMAIL]" },
  { type: "CARD", regex: /\b\d{4}[-.\s]?\d{4}[-.\s]?\d{4}[-.\s]?\d{4}\b/g, replacement: "[REDACTED_CARD]" },
  { type: "CARD", regex: /\b\d{13,19}\b/g, replacement: "[REDACTED_CARD]" },
  { type: "PHONE", regex: /\+?\d{1,4}[-.\s]?\(?\d{2,4}\)?[-.\s]?\d{2,4}[-.\s]?\d{2,4}[-.\s]?\d{0,4}/g, replacement: "[REDACTED_PHONE]" },
  { type: "TOKEN", regex: /Bearer\s+[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*/g, replacement: "[REDACTED_TOKEN]" },
  { type: "TOKEN", regex: /(?:access_token|refresh_token|api_key|apikey|auth)=["']?[A-Za-z0-9_-]+["']?/gi, replacement: "[REDACTED_TOKEN]" },
  { type: "TOKEN", regex: /(?:session|sid|jwt|token)=["']?[A-Za-z0-9_.-]+["']?/gi, replacement: "[REDACTED_TOKEN]" },
  { type: "BASE64", regex: /[A-Za-z0-9+/]{100,}={0,2}/g, replacement: "[REDACTED_BASE64]" },
];

/** Keys whose values are always replaced with [REDACTED] in metadata (case-insensitive). */
const SECRET_METADATA_KEYS = new Set(
  [
    "cookie",
    "set-cookie",
    "authorization",
    "token",
    "access_token",
    "refresh_token",
    "sid",
    "session",
    "jwt",
    "password",
    "secret",
    "api_key",
    "apikey",
    "auth",
  ].map((k) => k.toLowerCase())
);

const LARGE_STRING_THRESHOLD = 5000;

/**
 * Redact sensitive patterns from a string. Returns redacted string and summary counts.
 */
export function redactText(input: string): RedactTextResult {
  if (typeof input !== "string" || input.length === 0) {
    return { redacted: input, redactions: [] };
  }
  let redacted = input;
  const counts: Record<string, number> = {};
  for (const { type, regex, replacement } of PATTERNS) {
    const matches = redacted.match(regex);
    if (matches) {
      counts[type] = (counts[type] ?? 0) + matches.length;
      redacted = redacted.replace(regex, replacement);
    }
  }
  if (redacted.length > LARGE_STRING_THRESHOLD) {
    redacted = redacted.slice(0, LARGE_STRING_THRESHOLD) + "...[TRUNCATED]";
    counts["TRUNCATED"] = (counts["TRUNCATED"] ?? 0) + 1;
  }
  const redactions: RedactionItem[] = Object.entries(counts).map(([type, count]) => ({ type, count }));
  return { redacted, redactions };
}

/**
 * Redact metadata object: mask secret-like keys, redact string values, optionally drop textSample/domSample by level.
 * Returns a new object; does not mutate input.
 */
export function redactMetadata(
  metadata: Record<string, unknown> | null | undefined,
  level: EvidenceLevel
): Record<string, unknown> & { redactions?: RedactionItem[] } {
  if (metadata == null || typeof metadata !== "object") return {};

  const out: Record<string, unknown> = {};
  const allRedactions: RedactionItem[] = [];
  const mergedCounts: Record<string, number> = {};

  const keepTextSample = level === "standard" || level === "full";
  const keepDomSample = level === "full";

  for (const [key, value] of Object.entries(metadata)) {
    const keyLower = key.toLowerCase();

    if (keyLower === "textsample") {
      if (!keepTextSample) continue;
      if (typeof value === "string") {
        const { redacted, redactions } = redactText(value);
        out[key] = redacted;
        for (const r of redactions) mergedCounts[r.type] = (mergedCounts[r.type] ?? 0) + r.count;
      } else {
        out[key] = value;
      }
      continue;
    }
    if (keyLower === "domsample") {
      if (!keepDomSample) continue;
      if (typeof value === "string") {
        const { redacted, redactions } = redactText(value);
        out[key] = redacted;
        for (const r of redactions) mergedCounts[r.type] = (mergedCounts[r.type] ?? 0) + r.count;
      } else {
        out[key] = value;
      }
      continue;
    }

    if (SECRET_METADATA_KEYS.has(keyLower)) {
      out[key] = "[REDACTED]";
      mergedCounts["TOKEN"] = (mergedCounts["TOKEN"] ?? 0) + 1;
      continue;
    }

    if (typeof value === "string") {
      if (value.length > LARGE_STRING_THRESHOLD) {
        out[key] = "[REDACTED_LARGE]";
        mergedCounts["TRUNCATED"] = (mergedCounts["TRUNCATED"] ?? 0) + 1;
      } else {
        const { redacted, redactions } = redactText(value);
        out[key] = redacted;
        for (const r of redactions) mergedCounts[r.type] = (mergedCounts[r.type] ?? 0) + r.count;
      }
      continue;
    }

    if (value != null && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) {
      out[key] = redactMetadata(value as Record<string, unknown>, level);
      continue;
    }

    out[key] = value;
  }

  for (const [type, count] of Object.entries(mergedCounts)) {
    allRedactions.push({ type, count });
  }
  if (allRedactions.length > 0) out.redactions = allRedactions;
  return out as Record<string, unknown> & { redactions?: RedactionItem[] };
}
