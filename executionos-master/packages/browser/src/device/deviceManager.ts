/**
 * Device runtime: ensure/create device, start/stop (dev: persistent context dir; prod: container-ready).
 * No LLM dependency; interfaces allow future container/LLM plug-in.
 */
import { chromium } from "playwright";
import * as fs from "fs/promises";
import * as path from "path";
import type { Browser, BrowserContext } from "playwright";
import type { PrismaClient } from "@prisma/client";

const DEV_DATA_DIR = ".device-data";
const inMemoryDevices = new Map<
  string,
  { browser?: Browser; context: BrowserContext }
>();

function deviceDataDir(deviceId: string): string {
  return path.join(process.cwd(), DEV_DATA_DIR, deviceId);
}

/**
 * Ensure a device exists for the user (create if not). Returns the device.
 */
export async function ensureDevice(
  prisma: PrismaClient,
  userId: string
): Promise<{ id: string; ownerUserId: string; status: string }> {
  const existing = await prisma.device.findUnique({
    where: { ownerUserId: userId },
  });
  if (existing) return existing;

  const device = await prisma.device.create({
    data: {
      ownerUserId: userId,
      status: "active",
    },
  });
  return device;
}

/**
 * Start the device runtime. In dev: creates persistent context directory and launches Chromium.
 * In prod: would start container/VM (stub); code is structured for that.
 */
export async function startDevice(
  prisma: PrismaClient,
  deviceId: string
): Promise<void> {
  const device = await prisma.device.findUnique({
    where: { id: deviceId },
  });
  if (!device) throw new Error("Device not found");

  if (inMemoryDevices.has(deviceId)) return; // already running (dev)

  // Dev: persistent context directory per device
  const userDataDir = deviceDataDir(deviceId);
  await fs.mkdir(userDataDir, { recursive: true });

  await prisma.device.update({
    where: { id: deviceId },
    data: { status: "starting" },
  });

  try {
    const browser = await chromium.launch({
      headless: process.env.HEADLESS_DEVICE === "true",
      args: process.env.HEADLESS_DEVICE ? [] : ["--no-sandbox"],
    });
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 800 },
      // Persistent storage so login state survives (dev)
      storageState: undefined,
    });
    // In dev we could use launchPersistentContext instead for true persistence;
    // here we use a regular context and rely on DeviceSession for state.
    inMemoryDevices.set(deviceId, { browser, context });
    await prisma.device.update({
      where: { id: deviceId },
      data: { status: "active" },
    });
  } catch (e) {
    await prisma.device.update({
      where: { id: deviceId },
      data: { status: "error" },
    });
    throw e;
  }
}

/**
 * Stop the device. Dev: close browser and remove from map. Prod: would stop container.
 */
export async function stopDevice(deviceId: string): Promise<void> {
  const entry = inMemoryDevices.get(deviceId);
  if (entry) {
    if (entry.browser) await entry.browser.close().catch(() => {});
    else await entry.context.close().catch(() => {});
    inMemoryDevices.delete(deviceId);
  }
}

/**
 * Get the browser context for a device (dev only). Used by connect flow to open domain in device browser.
 */
export function getDeviceContext(
  deviceId: string
): BrowserContext | undefined {
  return inMemoryDevices.get(deviceId)?.context;
}

/**
 * Launch a persistent context for the device (dev). Use this when you want the connect flow
 * to use a real persistent directory so cookies/localStorage persist on disk.
 */
export async function launchPersistentContextForDevice(
  prisma: PrismaClient,
  deviceId: string
): Promise<BrowserContext> {
  const device = await prisma.device.findUnique({
    where: { id: deviceId },
  });
  if (!device) throw new Error("Device not found");

  const existing = inMemoryDevices.get(deviceId);
  if (existing) return existing.context;

  const userDataDir = deviceDataDir(deviceId);
  await fs.mkdir(userDataDir, { recursive: true });

  await prisma.device.update({
    where: { id: deviceId },
    data: { status: "starting" },
  });

  const context = await chromium.launchPersistentContext(userDataDir, {
    headless: process.env.HEADLESS_DEVICE === "true",
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 800 },
  });
  inMemoryDevices.set(deviceId, { context });
  await prisma.device.update({
    where: { id: deviceId },
    data: { status: "active" },
  });
  return context;
}
