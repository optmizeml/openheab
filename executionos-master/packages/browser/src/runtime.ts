import type { PrismaClient } from "@prisma/client";
import { chromium } from "playwright";
import type { Page } from "playwright";
import { getStorageState, ensureSession, NO_SESSION } from "./session";
import { capturePageSnapshot, type PageSnapshotPayload } from "./snapshot";

export interface WithBrowserPageOptions {
  prisma: PrismaClient;
  userId: string;
  domain?: string;
  startUrl?: string;
  ensureSessionFirst?: boolean;
}

export interface BrowserPageContext {
  page: Page;
  snapshot: (label?: string) => Promise<PageSnapshotPayload>;
}

/**
 * Run a function with a Playwright browser context and page.
 * Loads user storageState from vault, attaches navigation/console hooks,
 * and provides a snapshot helper for evidence.
 */
export async function withBrowserPage<T>(
  options: WithBrowserPageOptions,
  fn: (ctx: BrowserPageContext) => Promise<T>
): Promise<T> {
  const { prisma, userId, domain, startUrl, ensureSessionFirst = true } = options;

  if (ensureSessionFirst) {
    try {
      await ensureSession(prisma, userId, domain);
    } catch (err) {
      const code = (err as Error & { code?: string }).code;
      if (code === NO_SESSION) {
        const e = err as Error;
        (e as Error & { code?: string }).code = NO_SESSION;
        throw e;
      }
      throw err;
    }
  }

  const state = await getStorageState(prisma, userId, domain);
  const browser = await chromium.launch({ headless: true });
  try {
    const storageState = state ? JSON.parse(state) : undefined;
    const context = await browser.newContext({
      ...(storageState && { storageState }),
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
    });

    const consoleErrors: string[] = [];
    context.on("page", (page) => {
      page.on("console", (msg) => {
        const type = msg.type();
        if (type === "error") {
          const text = msg.text();
          consoleErrors.push(text);
        }
      });
    });

    const page = await context.newPage();
    if (startUrl) {
      await page.goto(startUrl, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
    }

    const snapshot = (label?: string) => capturePageSnapshot(page, label);

    const result = await fn({ page, snapshot });
    await context.close();
    return result;
  } finally {
    await browser.close();
  }
}
