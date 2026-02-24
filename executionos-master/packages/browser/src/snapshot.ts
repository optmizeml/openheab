import type { Page } from "playwright";

const TEXT_SAMPLE_MAX = 1500;
const DOM_SAMPLE_MAX = 50_000;

export interface PageSnapshotPayload {
  screenshotBase64: string;
  url: string;
  title: string;
  timestamp: string;
  textSample: string;
  domSample?: string;
  detectedBlockers: DetectedBlockers;
  label?: string;
}

export interface DetectedBlockers {
  captcha: boolean;
  loginRequired: boolean;
  rateLimited: boolean;
  blocked: boolean;
  signals: string[];
}

/**
 * Capture a full page snapshot: screenshot, url, title, text sample, optional DOM sample,
 * and blocker detection signals.
 */
export async function capturePageSnapshot(
  page: Page,
  label?: string
): Promise<PageSnapshotPayload> {
  const timestamp = new Date().toISOString();
  const url = page.url();
  const title = await page.title().catch(() => "");

  const screenshot = await page.screenshot({ type: "png", fullPage: false }).catch(() => Buffer.from(""));
  const screenshotBase64 = screenshot.toString("base64");

  let textSample = "";
  try {
    const body = await page.locator("body").first();
    textSample = await body.evaluate((el) => (el as { innerText?: string }).innerText ?? "").catch(() => "");
    textSample = textSample.replace(/\s+/g, " ").trim().slice(0, TEXT_SAMPLE_MAX);
  } catch {
    // ignore
  }

  let domSample: string | undefined;
  try {
    const body = await page.locator("body").first();
    const raw = await body.evaluate((el) => (el as { outerHTML?: string }).outerHTML ?? "").catch(() => "");
    domSample = raw.length > DOM_SAMPLE_MAX ? raw.slice(0, DOM_SAMPLE_MAX) + "..." : raw;
  } catch {
    // ignore
  }

  const detectedBlockers = await detectBlockersFromPage(page, url, title, textSample, domSample ?? "");

  return {
    screenshotBase64,
    url,
    title,
    timestamp,
    textSample,
    domSample,
    detectedBlockers,
    label,
  };
}

function detectBlockersFromPage(
  page: Page,
  url: string,
  title: string,
  textSample: string,
  domSample: string
): DetectedBlockers {
  const signals: string[] = [];
  const lowerText = (textSample + " " + title + " " + url).toLowerCase();
  const lowerDom = domSample.toLowerCase();

  const captcha =
    /captcha|recaptcha|hcaptcha|cloudflare.*challenge|verify you are human|are you a robot|unusual traffic/i.test(lowerText) ||
    lowerDom.includes("recaptcha") ||
    lowerDom.includes("cf-challenge");

  const loginRequired =
    /sign in|log in|login|sign up|create account|forgot password|password|you must be logged in/i.test(lowerText) ||
    lowerDom.includes('type="password"') ||
    /login|signin|auth/i.test(url);

  const rateLimited =
    /too many requests|rate limit|try again later|429|slow down|temporarily blocked/i.test(lowerText);

  if (captcha) signals.push("captcha");
  if (loginRequired) signals.push("login_required");
  if (rateLimited) signals.push("rate_limited");

  return {
    captcha,
    loginRequired,
    rateLimited,
    blocked: captcha || loginRequired || rateLimited,
    signals,
  };
}
