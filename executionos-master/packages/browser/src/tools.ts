import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { ToolDef } from "@executionos/core";
import type { ToolContext } from "@executionos/core";
import { ensureSession, getStorageState, NO_SESSION } from "./session";
import { withBrowserPage } from "./runtime";
import { capturePageSnapshot } from "./snapshot";
import { throwWithCode, CAPTCHA, LOGIN_REQUIRED, RATE_LIMITED, SELECTOR_MISSING, NAVIGATION_FAILED, UNKNOWN_LAYOUT } from "./errors";

function pageSnapshotEvidence(payload: {
  screenshotBase64: string;
  url: string;
  title: string;
  timestamp: string;
  textSample: string;
  domSample?: string;
  detectedBlockers: { captcha: boolean; loginRequired: boolean; rateLimited: boolean; blocked: boolean; signals: string[] };
  label?: string;
}) {
  return [
    {
      type: "page_snapshot" as const,
      uri: "",
      metadata: payload as unknown as Record<string, unknown>,
    },
  ];
}

const ensureSessionInput = z.object({ domain: z.string().optional() });
export const browserEnsureSessionTool: ToolDef = {
  name: "browser.ensureSession",
  description: "Ensure user has a browser session for the given domain; throws NO_SESSION if not",
  inputSchema: ensureSessionInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof ensureSessionInput>;
    try {
      await ensureSession(ctx.prisma, ctx.userId, input.domain);
      return { output: { ok: true }, evidence: [{ type: "log", uri: "browser-session-ok", metadata: {} }] };
    } catch (err) {
      const code = (err as Error & { code?: string }).code ?? "UNKNOWN";
      if (code === NO_SESSION) {
        const e = err as Error;
        (e as Error & { code?: string }).code = NO_SESSION;
        throw e;
      }
      throw err;
    }
  },
};

const openInput = z.object({ url: z.string().url() });
export const browserOpenTool: ToolDef = {
  name: "browser.open",
  description: "Navigate to URL; returns url/title; captures snapshot before and after",
  inputSchema: openInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof openInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        const snap = await snapshot("open");
        return { url: page.url(), title: await page.title(), snapshot: snap };
      }
    );
    return {
      output: { url: result.url, title: result.title },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const searchInput = z.object({ query: z.string() });
export const browserSearchTool: ToolDef = {
  name: "browser.search",
  description: "Universal web search via browser; returns top results { title, url, snippet }",
  inputSchema: searchInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof searchInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, startUrl: "https://www.google.com", ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        await page.getByRole("button", { name: /accept all|agree/i }).click({ timeout: 5000 }).catch(() => {});
        const searchBox = page.getByRole("combobox", { name: /search/i }).or(page.locator('input[name="q"]')).first();
        await searchBox.fill(input.query);
        await searchBox.press("Enter");
        await page.waitForLoadState("domcontentloaded");
        const snap = await snapshot("search");
        const results: { title: string; url: string; snippet: string }[] = [];
        const links = await page.locator("#search a h3").all();
        for (let i = 0; i < Math.min(links.length, 5); i++) {
          const h = links[i];
          if (!h) continue;
          const title = await h.textContent().catch(() => "");
          const a = h.locator("xpath=..").first();
          const href = await a.getAttribute("href").catch(() => "");
          const snippet = await page.locator("#search").locator("..").locator(".VwiC3b").nth(i).textContent().catch(() => "") ?? "";
          if (title && href?.startsWith("http")) results.push({ title, url: href, snippet });
        }
        return { results, snapshot: snap };
      }
    );
    const firstResultUrl = result.results[0]?.url;
    return {
      output: { results: result.results, firstResultUrl: firstResultUrl ?? undefined },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const clickBestMatchInput = z.object({
  text: z.string(),
  role: z.enum(["button", "link", "any"]).optional().default("any"),
  hrefIncludes: z.string().optional(),
  exact: z.boolean().optional().default(false),
});
export const browserClickBestMatchTool: ToolDef = {
  name: "browser.clickBestMatch",
  description: "Robust click by text, role, or hrefIncludes",
  inputSchema: clickBestMatchInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof clickBestMatchInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const tried: string[] = [];
        if (input.role === "button" || input.role === "any") {
          const btn = page.getByRole("button", { name: new RegExp(input.text, "i"), exact: input.exact });
          if (await btn.count() > 0) {
            await btn.first().click();
            return { snapshot: await snapshot("clickBestMatch") };
          }
          tried.push("button");
        }
        if (input.role === "link" || input.role === "any") {
          const link = page.getByRole("link", { name: new RegExp(input.text, "i"), exact: input.exact });
          if (await link.count() > 0) {
            await link.first().click();
            return { snapshot: await snapshot("clickBestMatch") };
          }
          tried.push("link");
        }
        const byText = page.getByText(input.text, { exact: input.exact });
        if (await byText.count() > 0) {
          await byText.first().click();
          return { snapshot: await snapshot("clickBestMatch") };
        }
        tried.push("getByText");
        if (input.hrefIncludes) {
          const a = page.locator(`a[href*="${input.hrefIncludes.replace(/"/g, '\\"')}"]`).first();
          if (await a.count() > 0) {
            await a.click();
            return { snapshot: await snapshot("clickBestMatch") };
          }
        }
        const locator = page.locator(`button:has-text("${input.text}"), a:has-text("${input.text}")`).first();
        if (await locator.count() > 0) {
          await locator.click();
          return { snapshot: await snapshot("clickBestMatch") };
        }
        const snap = await snapshot("clickBestMatch");
        if (snap.detectedBlockers.blocked) {
          if (snap.detectedBlockers.captcha) throwWithCode("Page shows captcha", CAPTCHA);
          if (snap.detectedBlockers.loginRequired) throwWithCode("Login required", LOGIN_REQUIRED);
          if (snap.detectedBlockers.rateLimited) throwWithCode("Rate limited", RATE_LIMITED);
        }
        throwWithCode(`Could not find clickable element for: ${input.text} (tried: ${tried.join(", ")})`, SELECTOR_MISSING);
      }
    );
    return { output: { clicked: true }, evidence: pageSnapshotEvidence(result.snapshot) };
  },
};

const typeSmartInput = z.object({
  labelOrPlaceholder: z.string(),
  text: z.string(),
  name: z.string().optional(),
});
export const browserTypeSmartTool: ToolDef = {
  name: "browser.typeSmart",
  description: "Find input by label, placeholder, or name; click and fill",
  inputSchema: typeSmartInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof typeSmartInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        let field = page.getByLabel(input.labelOrPlaceholder, { exact: false });
        if (await field.count() === 0) {
          field = page.locator(`input[placeholder*="${input.labelOrPlaceholder.replace(/"/g, '\\"')}"], textarea[placeholder*="${input.labelOrPlaceholder.replace(/"/g, '\\"')}"]`).first();
        }
        if (await field.count() === 0 && input.name) {
          field = page.locator(`input[name="${input.name}"], textarea[name="${input.name}"]`).first();
        }
        if (await field.count() === 0) {
          const snap = await snapshot("typeSmart");
          if (snap.detectedBlockers.captcha) throwWithCode("Page shows captcha", CAPTCHA);
          if (snap.detectedBlockers.loginRequired) throwWithCode("Login required", LOGIN_REQUIRED);
          if (snap.detectedBlockers.rateLimited) throwWithCode("Rate limited", RATE_LIMITED);
          throwWithCode(`Could not find input for: ${input.labelOrPlaceholder}`, SELECTOR_MISSING);
        }
        await field.first().click();
        await field.first().fill(input.text);
        return { snapshot: await snapshot("typeSmart") };
      }
    );
    return { output: { typed: true }, evidence: pageSnapshotEvidence(result.snapshot) };
  },
};

const extractStructuredInput = z.object({
  schema: z.record(z.unknown()).optional(),
  selectors: z.record(z.string()).optional(),
  strategy: z.enum(["table", "cards", "auto"]).optional().default("auto"),
});
export const browserExtractStructuredTool: ToolDef = {
  name: "browser.extractStructured",
  description: "Extract structured data by selectors or strategy",
  inputSchema: extractStructuredInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof extractStructuredInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const out: Record<string, string> = {};
        for (const [key, selector] of Object.entries(input.selectors ?? {})) {
          const el = await page.locator(selector).first();
          out[key] = (await el.textContent().catch(() => "")) ?? "";
        }
        const snap = await snapshot("extractStructured");
        return { data: out, snapshot: snap };
      }
    );
    return { output: result.data, evidence: pageSnapshotEvidence(result.snapshot) };
  },
};

const waitForConditionInput = z.object({
  text: z.string().optional(),
  selector: z.string().optional(),
  urlIncludes: z.string().optional(),
  timeoutMs: z.number().optional().default(15000),
});
export const browserWaitForConditionTool: ToolDef = {
  name: "browser.waitForCondition",
  description: "Wait for text, selector, or url to appear",
  inputSchema: waitForConditionInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof waitForConditionInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const timeout = input.timeoutMs ?? 15000;
        if (input.selector) await page.locator(input.selector).first().waitFor({ state: "visible", timeout });
        if (input.text) await page.getByText(input.text, { exact: false }).first().waitFor({ state: "visible", timeout });
        if (input.urlIncludes) {
          await page.waitForURL((url) => url.href.includes(input.urlIncludes!), { timeout });
        }
        return { snapshot: await snapshot("waitForCondition") };
      }
    );
    return { output: { ok: true }, evidence: pageSnapshotEvidence(result.snapshot) };
  },
};

export const browserDetectBlockersTool: ToolDef = {
  name: "browser.detectBlockers",
  description: "Detect captcha, login, rate limit on current page",
  inputSchema: z.object({}),
  execute: async (ctx) => {
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const snap = await snapshot("detectBlockers");
        return snap.detectedBlockers;
      }
    );
    return {
      output: result,
      evidence: [{ type: "log", uri: "detectBlockers", metadata: result as unknown as Record<string, unknown> }],
    };
  },
};

const snapshotInput = z.object({ label: z.string().optional() });
export const browserSnapshotTool: ToolDef = {
  name: "browser.snapshot",
  description: "Capture page snapshot (screenshot, url, title, text sample)",
  inputSchema: snapshotInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof snapshotInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ snapshot }) => {
        return snapshot(input.label);
      }
    );
    return {
      output: {
        url: result.url,
        title: result.title,
        timestamp: result.timestamp,
        detectedBlockers: result.detectedBlockers,
      },
      evidence: pageSnapshotEvidence(result),
    };
  },
};

const mapSiteInput = z.object({
  url: z.string().url().optional(),
  maxLinks: z.number().optional().default(50),
  includeButtons: z.boolean().optional().default(true),
  includeForms: z.boolean().optional().default(true),
});
export const browserMapSiteTool: ToolDef = {
  name: "browser.mapSite",
  description: "Extract site map: nav links, buttons, forms from current or given URL page",
  inputSchema: mapSiteInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof mapSiteInput>;
    const result = await withBrowserPage(
      {
        prisma: ctx.prisma,
        userId: ctx.userId,
        ensureSessionFirst: true,
        startUrl: input.url,
      },
      async ({ page, snapshot }) => {
        if (input.url) {
          await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        }
        const maxLinks = input.maxLinks ?? 50;
        const map = await page.evaluate(
          (opts: { maxLinks: number; includeButtons: boolean; includeForms: boolean }) => {
            const navLinks: { text: string; url: string }[] = [];
            const sel = "nav a, header a, [role=navigation] a, .nav a, .header a";
            (globalThis as unknown as { document: { querySelectorAll: (s: string) => { forEach: (f: (a: unknown) => void) => void } } }).document.querySelectorAll(sel).forEach((a: unknown) => {
              const el = a as { href?: string; innerText?: string };
              const href = el.href;
              const text = (el.innerText ?? "").trim();
              if (href && text && href.startsWith("http") && navLinks.length < opts.maxLinks) {
                navLinks.push({ text, url: href });
              }
            });
            const doc = (globalThis as unknown as { document: { querySelectorAll: (s: string) => { forEach: (f: (a: unknown) => void) => void } } }).document;
            if (navLinks.length < opts.maxLinks) {
              doc.querySelectorAll("a[href]").forEach((a: unknown) => {
                const el = a as { href?: string; innerText?: string };
                if (navLinks.length >= opts.maxLinks) return;
                const href = el.href;
                const text = (el.innerText ?? "").trim();
                if (href && text && href.startsWith("http") && !navLinks.some((l) => l.url === href && l.text === text)) {
                  navLinks.push({ text, url: href });
                }
              });
            }
            const buttons: { text: string; role: string }[] = [];
            if (opts.includeButtons) {
              doc.querySelectorAll("button, [role=button], input[type=submit], input[type=button], a.button").forEach((el: unknown) => {
                const e = el as { innerText?: string; value?: string; getAttribute?: (s: string) => string | null; tagName?: string };
                const text = (e.innerText ?? e.value ?? "").trim();
                const role = e.getAttribute?.("role") ?? (e.tagName === "BUTTON" ? "button" : "button");
                if (text && buttons.length < 30) buttons.push({ text, role });
              });
            }
            const forms: { labels: string[] }[] = [];
            if (opts.includeForms) {
              doc.querySelectorAll("form").forEach((form: unknown) => {
                const labels: string[] = [];
                (form as { querySelectorAll: (s: string) => { forEach: (f: (el: unknown) => void) => void } }).querySelectorAll("label, input[placeholder], input[name], textarea[placeholder], select").forEach((el: unknown) => {
                  const e = el as { innerText?: string; placeholder?: string; name?: string };
                  const label = (e.innerText ?? e.placeholder ?? e.name ?? "").trim();
                  if (label && labels.length < 20) labels.push(label);
                });
                if (labels.length > 0) forms.push({ labels });
              });
            }
            return { navLinks, buttons, forms };
          },
          { maxLinks, includeButtons: input.includeButtons ?? true, includeForms: input.includeForms ?? true }
        );
        const snap = await snapshot("mapSite");
        return {
          url: page.url(),
          title: await page.title(),
          navLinks: map.navLinks,
          buttons: map.buttons,
          forms: map.forms,
          snapshot: snap,
        };
      }
    );
    return {
      output: {
        url: result.url,
        title: result.title,
        navLinks: result.navLinks,
        buttons: result.buttons,
        forms: result.forms,
      },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const ROUTE_GOAL_KEYWORDS: Record<string, string[]> = {
  cancel_subscription: ["cancel", "subscription", "plan", "manage", "billing", "membership", "end subscription"],
  refund: ["refund", "return", "dispute", "money back", "request refund"],
  contact_support: ["support", "help", "contact", "ticket", "customer service", "get help", "help center"],
  login: ["sign in", "log in", "login", "signin"],
  billing: ["billing", "payment", "invoice", "subscription", "plan", "account"],
  account: ["account", "profile", "settings", "my account", "account settings"],
  checkout: ["checkout", "cart", "buy", "purchase", "order"],
  settings: ["settings", "preferences", "account", "profile"],
  download_invoice: ["invoice", "download", "billing", "receipt", "statement"],
  update_profile: ["profile", "update", "edit profile", "account"],
  upload: ["upload", "post", "publish", "new", "create"],
  profile: ["profile", "account", "settings", "edit profile"],
};

const routeToGoalInput = z.object({
  goal: z.enum([
    "cancel_subscription", "refund", "contact_support", "login", "billing", "account",
    "checkout", "settings", "download_invoice", "update_profile",
  ]),
  hints: z.array(z.string()).optional(),
  url: z.string().url().optional(),
});
export const browserRouteToGoalTool: ToolDef = {
  name: "browser.routeToGoal",
  description: "Find best action (click or open) to reach goal using keyword matching on page map",
  inputSchema: routeToGoalInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof routeToGoalInput>;
    const result = await withBrowserPage(
      {
        prisma: ctx.prisma,
        userId: ctx.userId,
        ensureSessionFirst: true,
        startUrl: input.url,
      },
      async ({ page, snapshot }) => {
        if (input.url) {
          await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        }
        const map = await page.evaluate((maxLinks: number) => {
          const navLinks: { text: string; url: string }[] = [];
          const d = (globalThis as unknown as { document: { querySelectorAll: (s: string) => { forEach: (f: (a: unknown) => void) => void } } }).document;
          d.querySelectorAll("nav a, header a, [role=navigation] a, a[href]").forEach((a: unknown) => {
            const el = a as { href?: string; innerText?: string };
            const href = el.href;
            const text = (el.innerText ?? "").trim();
            if (href && text && href.startsWith("http") && navLinks.length < maxLinks) {
              if (!navLinks.some((l) => l.url === href && l.text === text)) navLinks.push({ text, url: href });
            }
          });
          const buttons: { text: string }[] = [];
          d.querySelectorAll("button, [role=button], input[type=submit], a.button").forEach((el: unknown) => {
            const e = el as { innerText?: string; value?: string };
            const text = (e.innerText ?? e.value ?? "").trim();
            if (text && buttons.length < 30) buttons.push({ text });
          });
          return { navLinks, buttons };
        }, 80);
        const snap = await snapshot("routeToGoal");
        const keywords = [
          ...(ROUTE_GOAL_KEYWORDS[input.goal] ?? []),
          ...(input.hints ?? []),
        ];
        const lower = (s: string) => s.toLowerCase();
        const allText = [
          ...map.navLinks.map((l) => l.text),
          ...map.buttons.map((b) => b.text),
        ];
        const reasons: string[] = [];
        let bestScore = 0;
        let bestAction: "click" | "open" = "click";
        let bestText: string | null = null;
        let bestUrl: string | null = null;
        for (const kw of keywords) {
          const k = lower(kw);
          for (const link of map.navLinks) {
            const t = lower(link.text);
            const score = t.includes(k) ? (t === k ? 1 : 0.8) : (t.split(/\s+/).some((w) => w.includes(k)) ? 0.6 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestAction = "open";
              bestText = link.text;
              bestUrl = link.url;
              reasons.push(`nav link "${link.text}" matches "${kw}"`);
            }
          }
          for (const btn of map.buttons) {
            const t = lower(btn.text);
            const score = t.includes(k) ? (t === k ? 1 : 0.8) : (t.split(/\s+/).some((w) => w.includes(k)) ? 0.6 : 0);
            if (score > bestScore) {
              bestScore = score;
              bestAction = "click";
              bestText = btn.text;
              bestUrl = null;
              reasons.push(`button "${btn.text}" matches "${kw}"`);
            }
          }
        }
        const confidence = bestScore > 0 ? Math.min(1, bestScore + 0.2) : 0;
        if (confidence < 0.5) {
          if (snap.detectedBlockers.blocked) {
            if (snap.detectedBlockers.captcha) throwWithCode("Page shows captcha", CAPTCHA);
            if (snap.detectedBlockers.loginRequired) throwWithCode("Login required", LOGIN_REQUIRED);
          }
          throwWithCode(
            `Could not find route to goal "${input.goal}" on this page (confidence ${confidence.toFixed(2)})`,
            UNKNOWN_LAYOUT
          );
        }
        return {
          action: bestAction,
          targetText: bestText ?? undefined,
          targetUrl: bestUrl ?? undefined,
          confidence,
          reasons,
          snapshot: snap,
        };
      }
    );
    return {
      output: {
        action: result.action,
        targetText: result.targetText,
        targetUrl: result.targetUrl,
        confidence: result.confidence,
        reasons: result.reasons,
      },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const GOAL_REACHED_PATTERNS: Record<string, RegExp> = {
  cancel_subscription: /cancel|end|terminate|subscription/i,
  refund: /refund|return|dispute|money back/i,
  contact_support: /support|contact|help|ticket|customer service/i,
  billing: /billing|plan|subscription|payment|invoice/i,
  account: /account|profile|settings/i,
  checkout: /checkout|cart|order|purchase/i,
  settings: /settings|preferences|account|profile/i,
  download_invoice: /invoice|download|billing|receipt|statement/i,
  upload: /upload|post|publish|create/i,
  profile: /profile|account|settings|edit/i,
};

const navigateToSectionInput = z.object({
  goal: z.enum([
    "cancel_subscription", "refund", "contact_support", "billing", "account",
    "checkout", "settings", "download_invoice", "upload", "profile",
  ]),
  maxHops: z.number().optional().default(4),
  hints: z.array(z.string()).optional(),
  url: z.string().url().optional(),
});
export const browserNavigateToSectionTool: ToolDef = {
  name: "browser.navigateToSection",
  description: "Goal-seeking navigation: mapSite + routeToGoal + clickBestMatch loop until goal section reached or maxHops",
  inputSchema: navigateToSectionInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof navigateToSectionInput>;
    const result = await withBrowserPage(
      {
        prisma: ctx.prisma,
        userId: ctx.userId,
        ensureSessionFirst: true,
        startUrl: input.url,
      },
      async ({ page, snapshot }) => {
        if (input.url) {
          await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        }
        const hops: { url: string; clickedText: string; confidence: number }[] = [];
        const keywords = [
          ...(ROUTE_GOAL_KEYWORDS[input.goal] ?? []),
          ...(input.hints ?? []),
        ];
        const maxHops = input.maxHops ?? 4;
        let reached = false;
        let reason = "max hops reached";

        for (let hop = 0; hop < maxHops; hop++) {
          const currentUrl = page.url();
          const snap = await snapshot("navigateToSection");
          if (snap.detectedBlockers.captcha) throwWithCode("Page shows captcha", CAPTCHA);
          if (snap.detectedBlockers.loginRequired) throwWithCode("Login required", LOGIN_REQUIRED);
          if (snap.detectedBlockers.rateLimited) throwWithCode("Rate limited", RATE_LIMITED);

          const textSample = snap.textSample ?? "";
          const pattern = GOAL_REACHED_PATTERNS[input.goal];
          if (pattern && (pattern.test(currentUrl) || pattern.test(textSample))) {
            reached = true;
            reason = `Goal "${input.goal}" detected on page (url or text)`;
            break;
          }

          const map = await page.evaluate((maxLinks: number) => {
            const navLinks: { text: string; url: string }[] = [];
            const d = (globalThis as unknown as { document: { querySelectorAll: (s: string) => { forEach: (f: (a: unknown) => void) => void } } }).document;
            d.querySelectorAll("nav a, header a, [role=navigation] a, a[href]").forEach((a: unknown) => {
              const el = a as { href?: string; innerText?: string };
              const href = el.href;
              const text = (el.innerText ?? "").trim();
              if (href && text && href.startsWith("http") && navLinks.length < maxLinks) {
                if (!navLinks.some((l) => l.url === href && l.text === text)) navLinks.push({ text, url: href });
              }
            });
            const buttons: { text: string }[] = [];
            d.querySelectorAll("button, [role=button], input[type=submit], a.button").forEach((el: unknown) => {
              const e = el as { innerText?: string; value?: string };
              const text = (e.innerText ?? e.value ?? "").trim();
              if (text && buttons.length < 30) buttons.push({ text });
            });
            return { navLinks, buttons };
          }, 80);

          const lower = (s: string) => s.toLowerCase();
          let bestScore = 0;
          let bestText: string | null = null;
          let bestUrl: string | null = null;
          for (const kw of keywords) {
            const k = lower(kw);
            for (const link of map.navLinks) {
              const t = lower(link.text);
              const score = t.includes(k) ? (t === k ? 1 : 0.8) : (t.split(/\s+/).some((w) => w.includes(k)) ? 0.6 : 0);
              if (score > bestScore) {
                bestScore = score;
                bestText = link.text;
                bestUrl = link.url;
              }
            }
            for (const btn of map.buttons) {
              const t = lower(btn.text);
              const score = t.includes(k) ? (t === k ? 1 : 0.8) : (t.split(/\s+/).some((w) => w.includes(k)) ? 0.6 : 0);
              if (score > bestScore) {
                bestScore = score;
                bestText = btn.text;
                bestUrl = null;
              }
            }
          }
          const confidence = bestScore > 0 ? Math.min(1, bestScore + 0.2) : 0;
          if (confidence < 0.5) {
            reason = `No route found at hop ${hop + 1} (confidence ${confidence.toFixed(2)})`;
            reached = false;
            break;
          }

          const clickedText = bestText ?? "";
          if (bestUrl) {
            await page.goto(bestUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
          } else {
            const btn = page.getByRole("button", { name: new RegExp(clickedText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") });
            if ((await btn.count()) > 0) {
              await btn.first().click();
            } else {
              const link = page.getByRole("link", { name: new RegExp(clickedText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") });
              if ((await link.count()) > 0) {
                await link.first().click();
              } else {
                await page.getByText(clickedText, { exact: false }).first().click();
              }
            }
            await page.waitForLoadState("domcontentloaded").catch(() => {});
          }
          hops.push({ url: page.url(), clickedText, confidence });
        }

        const finalUrl = page.url();
        const lastSnap = await snapshot("navigateToSection_final");
        return {
          reached,
          hops,
          finalUrl,
          reason,
          snapshot: lastSnap,
        };
      }
    );
    return {
      output: {
        reached: result.reached,
        hops: result.hops,
        finalUrl: result.finalUrl,
        reason: result.reason,
      },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

// Legacy aliases for backward compatibility with templates (browser.goto, browser.click, browser.type, etc.)
const gotoInput = z.object({ url: z.string().url() });
export const browserGotoTool: ToolDef = {
  name: "browser.goto",
  description: "Navigate to URL (alias for browser.open)",
  inputSchema: gotoInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof gotoInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        return snapshot("goto");
      }
    );
    return {
      output: { url: input.url },
      evidence: pageSnapshotEvidence(result),
    };
  },
};

const clickInput = z.object({ selector: z.string(), url: z.string().url().optional(), text: z.string().optional() });
export const browserClickTool: ToolDef = {
  name: "browser.click",
  description: "Click by selector or by text (browser.clickBestMatch)",
  inputSchema: clickInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof clickInput>;
    if (input.text) {
      return browserClickBestMatchTool.execute(ctx, { text: input.text });
    }
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        if (input.url) await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.locator(input.selector).first().click();
        return snapshot("click");
      }
    );
    return { output: { clicked: input.selector }, evidence: pageSnapshotEvidence(result) };
  },
};

const typeInput = z.object({ selector: z.string().optional(), text: z.string(), url: z.string().url().optional(), labelOrPlaceholder: z.string().optional() });
export const browserTypeTool: ToolDef = {
  name: "browser.type",
  description: "Type text into selector or use typeSmart by label",
  inputSchema: typeInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof typeInput>;
    if (input.labelOrPlaceholder && input.text) {
      return browserTypeSmartTool.execute(ctx, { labelOrPlaceholder: input.labelOrPlaceholder, text: input.text });
    }
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        if (input.url) await page.goto(input.url, { waitUntil: "domcontentloaded", timeout: 30000 });
        const sel = input.selector ?? "input[type=text], input:not([type]), textarea";
        await page.locator(sel).first().fill(input.text);
        return snapshot("type");
      }
    );
    return { output: { typed: true }, evidence: pageSnapshotEvidence(result) };
  },
};

const screenshotInput = z.object({ label: z.string().optional(), url: z.string().url().optional() });
export const browserScreenshotTool: ToolDef = {
  name: "browser.screenshot",
  description: "Take screenshot (captures page_snapshot)",
  inputSchema: screenshotInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof screenshotInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true, startUrl: input.url },
      async ({ snapshot }) => snapshot(input.label)
    );
    return { output: { taken: true }, evidence: pageSnapshotEvidence(result) };
  },
};

const waitForInput = z.object({ selector: z.string().optional(), text: z.string().optional(), timeout: z.number().optional() });
export const browserWaitForTool: ToolDef = {
  name: "browser.waitFor",
  description: "Wait for selector or text",
  inputSchema: waitForInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof waitForInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const timeout = (input.timeout ?? 5000);
        if (input.selector) await page.locator(input.selector).first().waitFor({ state: "visible", timeout });
        if (input.text) await page.getByText(input.text).first().waitFor({ state: "visible", timeout });
        return snapshot("waitFor");
      }
    );
    return { output: { ok: true }, evidence: pageSnapshotEvidence(result) };
  },
};

const extractInput = z.object({ selectors: z.record(z.string()).optional(), url: z.string().url().optional() });
export const browserExtractTool: ToolDef = {
  name: "browser.extract",
  description: "Extract data by selectors",
  inputSchema: extractInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof extractInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true, startUrl: input.url },
      async ({ page, snapshot }) => {
        const out: Record<string, string> = {};
        for (const [key, selector] of Object.entries(input.selectors ?? {})) {
          const el = await page.locator(selector).first();
          out[key] = (await el.textContent().catch(() => "")) ?? "";
        }
        return { data: out, snapshot: await snapshot("extract") };
      }
    );
    return {
      output: result.data,
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const downloadLatestInput = z.object({
  triggerClick: z.string().optional(),
  timeoutMs: z.number().optional().default(30000),
});
export const browserDownloadLatestTool: ToolDef = {
  name: "browser.downloadLatest",
  description: "Wait for a download (optionally trigger by clicking link/button text); returns file path evidence",
  inputSchema: downloadLatestInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof downloadLatestInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const timeout = input.timeoutMs ?? 30000;
        const download = input.triggerClick
          ? (
              await Promise.all([
                page.waitForEvent("download", { timeout }),
                page.getByText(input.triggerClick, { exact: false }).first().click(),
              ])
            )[0]
          : await page.waitForEvent("download", { timeout });
        const filePath = await download.path();
        const uri = filePath ? `file://${filePath}` : "";
        const snap = await snapshot("downloadLatest");
        return { filePath: filePath ?? "", uri, snapshot: snap };
      }
    );
    return {
      output: { filePath: result.filePath, uri: result.uri },
      evidence: [
        ...pageSnapshotEvidence(result.snapshot),
        { type: "file" as const, uri: result.uri, metadata: { filePath: result.filePath } },
      ],
    };
  },
};

const uploadFileInput = z.object({
  labelOrPlaceholder: z.string(),
  filePath: z.string(),
});
export const browserUploadFileTool: ToolDef = {
  name: "browser.uploadFile",
  description: "Find file input by label/placeholder and set the file",
  inputSchema: uploadFileInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof uploadFileInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        let field = page.getByLabel(input.labelOrPlaceholder, { exact: false });
        if ((await field.count()) === 0) {
          field = page.locator(
            `input[type=file][placeholder*="${input.labelOrPlaceholder.replace(/"/g, '\\"')}"], input[type=file]`
          ).first();
        }
        if ((await field.count()) === 0) {
          const snap = await snapshot("uploadFile");
          if (snap.detectedBlockers.captcha) throwWithCode("Page shows captcha", CAPTCHA);
          if (snap.detectedBlockers.loginRequired) throwWithCode("Login required", LOGIN_REQUIRED);
          throwWithCode(`Could not find file input: ${input.labelOrPlaceholder}`, SELECTOR_MISSING);
        }
        await field.first().setInputFiles(input.filePath);
        return { snapshot: await snapshot("uploadFile") };
      }
    );
    return { output: { uploaded: true }, evidence: pageSnapshotEvidence(result.snapshot) };
  },
};

const fillFormFieldsSchema = z.array(z.object({ label: z.string(), value: z.string() }));
const fillFormInput = z.object({ fields: fillFormFieldsSchema });
export const browserFillFormTool: ToolDef = {
  name: "browser.fillForm",
  description: "Fill multiple form fields by label; uses typeSmart-style resolution, snapshot after",
  inputSchema: fillFormInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof fillFormInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        for (const field of input.fields) {
          let el = page.getByLabel(field.label, { exact: false });
          if ((await el.count()) === 0) {
            el = page.locator(
              `input[placeholder*="${field.label.replace(/"/g, '\\"')}"], textarea[placeholder*="${field.label.replace(/"/g, '\\"')}"]`
            ).first();
          }
          if ((await el.count()) === 0) {
            el = page.locator(`input[name="${field.label}"], textarea[name="${field.label}"]`).first();
          }
          if ((await el.count()) === 0) {
            const snap = await snapshot("fillForm");
            if (snap.detectedBlockers.captcha) throwWithCode("Page shows captcha", CAPTCHA);
            if (snap.detectedBlockers.loginRequired) throwWithCode("Login required", LOGIN_REQUIRED);
            throwWithCode(`Could not find field: ${field.label}`, SELECTOR_MISSING);
          }
          await el.first().click();
          await el.first().fill(field.value);
        }
        return { snapshot: await snapshot("fillForm") };
      }
    );
    return { output: { filled: true }, evidence: pageSnapshotEvidence(result.snapshot) };
  },
};

// ——— 18C: Universal login intelligence ———
const findLoginWallInput = z.object({ domain: z.string().optional() });
export const browserFindLoginWallTool: ToolDef = {
  name: "browser.findLoginWall",
  description: "Detect if current page shows a login wall; returns loginDetected, signals, confidence",
  inputSchema: findLoginWallInput,
  execute: async (ctx, raw) => {
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, domain: (raw as { domain?: string }).domain, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const snap = await snapshot("findLoginWall");
        const url = page.url();
        const lower = (snap.textSample + " " + url).toLowerCase();
        const signals: string[] = [];
        if (/sign in|log in|password|email|continue with google/i.test(lower)) signals.push("text_login_signals");
        if (/\/login|\/signin|\/auth/i.test(url)) signals.push("url_auth_path");
        const passwordField = await page.locator('input[type="password"]').count() > 0;
        if (passwordField) signals.push("password_field");
        const loginDetected = snap.detectedBlockers.loginRequired || signals.length >= 2 || passwordField;
        const confidence = loginDetected ? Math.min(0.95, 0.5 + signals.length * 0.15) : 0.1;
        return { loginDetected, signals, confidence, snapshot: snap };
      }
    );
    return {
      output: { loginDetected: result.loginDetected, signals: result.signals, confidence: result.confidence },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

export const browserDetect2FATool: ToolDef = {
  name: "browser.detect2FA",
  description: "Detect if page is asking for 2FA/OTP code",
  inputSchema: z.object({}),
  execute: async (ctx) => {
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const snap = await snapshot("detect2FA");
        const lower = snap.textSample.toLowerCase();
        const signals: string[] = [];
        const methodHints: string[] = [];
        if (/verification code|otp|2-step|authenticator|sms code|enter code|two-factor/i.test(lower)) {
          signals.push("2fa_text");
          if (/sms|text/i.test(lower)) methodHints.push("SMS");
          if (/authenticator|app/i.test(lower)) methodHints.push("Authenticator");
        }
        const codeInput = await page.locator('input[maxlength="6"], input[inputmode="numeric"]').count() > 0;
        if (codeInput) signals.push("code_input");
        const needsCode = signals.length >= 1 || codeInput;
        return { needsCode, methodHints, signals, snapshot: snap };
      }
    );
    return {
      output: { needsCode: result.needsCode, methodHints: result.methodHints, signals: result.signals },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

export const browserDetectCaptchaTool: ToolDef = {
  name: "browser.detectCaptcha",
  description: "Detect if page shows captcha (recaptcha, hcaptcha, cloudflare)",
  inputSchema: z.object({}),
  execute: async (ctx) => {
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const snap = await snapshot("detectCaptcha");
        const lower = (snap.textSample + (snap.domSample ?? "")).toLowerCase();
        const signals: string[] = [];
        const vendorHints: string[] = [];
        if (/captcha|i'm not a robot|recaptcha/i.test(lower)) {
          signals.push("captcha_text");
          if (/recaptcha/i.test(lower)) vendorHints.push("reCAPTCHA");
        }
        if (/hcaptcha/i.test(lower)) vendorHints.push("hCaptcha");
        if (/cloudflare|cf-challenge/i.test(lower)) vendorHints.push("Cloudflare");
        const captcha = snap.detectedBlockers.captcha || signals.length >= 1 || vendorHints.length >= 1;
        return { captcha, vendorHints, signals, snapshot: snap };
      }
    );
    return {
      output: { captcha: result.captcha, vendorHints: result.vendorHints, signals: result.signals },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const findAndClickInput = z.object({ intents: z.array(z.string()) });
const COMMON_ACTION_TEXTS = ["Sign in", "Log in", "Login", "Continue", "Next", "Submit", "Confirm", "Sign In", "Log In"];
export const browserFindAndClickTool: ToolDef = {
  name: "browser.findAndClick",
  description: "Try to click a button/link matching common actions (login, continue, next, submit)",
  inputSchema: findAndClickInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof findAndClickInput>;
    const intents = input.intents?.length ? input.intents : COMMON_ACTION_TEXTS;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        let clicked = false;
        let matchedText: string | undefined;
        for (const text of intents) {
          const btn = page.getByRole("button", { name: new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") })
            .or(page.getByRole("link", { name: new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }))
            .first();
          if ((await btn.count()) > 0) {
            await btn.click().catch(() => {});
            clicked = true;
            matchedText = text;
            break;
          }
        }
        const snap = await snapshot("findAndClick");
        return { clicked, matchedText, reason: clicked ? `Clicked: ${matchedText}` : "No matching button/link found", snapshot: snap };
      }
    );
    return {
      output: { clicked: result.clicked, matchedText: result.matchedText, reason: result.reason },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

const completeLoginAssistInput = z.object({ emailHint: z.string().optional(), domain: z.string().optional() });
export const browserCompleteLoginAssistTool: ToolDef = {
  name: "browser.completeLoginAssist",
  description: "Try to fill email and click continue; stops if password field appears (user must complete in device)",
  inputSchema: completeLoginAssistInput,
  execute: async (ctx, raw) => {
    const input = raw as z.infer<typeof completeLoginAssistInput>;
    const result = await withBrowserPage(
      { prisma: ctx.prisma, userId: ctx.userId, domain: input.domain, ensureSessionFirst: true },
      async ({ page, snapshot }) => {
        const passwordVisible = (await page.locator('input[type="password"]').count()) > 0;
        if (passwordVisible) {
          const snap = await snapshot("completeLoginAssist");
          return { progressed: true, reason: "Password entry required; user should complete in device", snapshot: snap };
        }
        if (input.emailHint) {
          const emailField = page.locator('input[type="email"], input[name="email"], input[placeholder*="email" i]').first();
          if ((await emailField.count()) > 0) {
            await emailField.fill(input.emailHint).catch(() => {});
          }
        }
        const continueBtn = page.getByRole("button", { name: /continue|next|sign in/i }).first();
        if ((await continueBtn.count()) > 0) {
          await continueBtn.click().catch(() => {});
          await page.waitForLoadState("domcontentloaded").catch(() => {});
        }
        const snap = await snapshot("completeLoginAssist");
        const passwordNow = (await page.locator('input[type="password"]').count()) > 0;
        const reason = passwordNow
          ? "Password entry required; user should complete in device"
          : "Filled email and clicked continue if possible";
        return { progressed: true, reason, snapshot: snap };
      }
    );
    return {
      output: { progressed: result.progressed, reason: result.reason },
      evidence: pageSnapshotEvidence(result.snapshot),
    };
  },
};

export function registerBrowserTools(register: (tool: ToolDef) => void): void {
  register(browserEnsureSessionTool);
  register(browserOpenTool);
  register(browserGotoTool);
  register(browserSearchTool);
  register(browserClickBestMatchTool);
  register(browserClickTool);
  register(browserTypeSmartTool);
  register(browserTypeTool);
  register(browserExtractStructuredTool);
  register(browserExtractTool);
  register(browserWaitForConditionTool);
  register(browserWaitForTool);
  register(browserDetectBlockersTool);
  register(browserFindLoginWallTool);
  register(browserDetect2FATool);
  register(browserDetectCaptchaTool);
  register(browserFindAndClickTool);
  register(browserCompleteLoginAssistTool);
  register(browserSnapshotTool);
  register(browserScreenshotTool);
  register(browserMapSiteTool);
  register(browserRouteToGoalTool);
  register(browserNavigateToSectionTool);
  register(browserDownloadLatestTool);
  register(browserUploadFileTool);
  register(browserFillFormTool);
}
