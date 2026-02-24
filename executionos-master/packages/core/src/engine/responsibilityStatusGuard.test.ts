/**
 * Contract: Only finalizeRun (and user pause/resume in PATCH) may update Responsibility.status.
 * This test scans the repo and fails if it finds direct responsibility status updates elsewhere.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it, expect } from "vitest";

const ROOT = join(__dirname, "../../../..");
const ALLOWED_PATHS = [
  "packages/core/src/engine/finalizeRun.ts",
  "apps/web/src/app/api/responsibilities/[id]/route.ts",
];
const MIGRATIONS_DIR = "packages/core/prisma/migrations";

function* walk(dir: string, base = ""): Generator<string> {
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const e of entries) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (e.name === "node_modules" || e.name === "dist" || e.name === ".git") continue;
      yield* walk(join(dir, e.name), rel);
    } else if (e.isFile() && (e.name.endsWith(".ts") || e.name.endsWith(".tsx"))) {
      yield rel;
    }
  }
}

function isAllowed(path: string): boolean {
  const normalized = path.replace(/\\/g, "/");
  if (ALLOWED_PATHS.some((a) => normalized.endsWith(a))) return true;
  if (normalized.includes(MIGRATIONS_DIR)) return true;
  return false;
}

function hasResponsibilityStatusUpdate(content: string, filePath: string): boolean {
  const updateRe = /\.responsibility\s*\.\s*update\s*\(/;
  const statusRe = /status\s*:\s*["']?(?:active|needs_you|paused|satisfied|error)["']?/;
  if (!updateRe.test(content) || !statusRe.test(content)) return false;
  const normalizedPath = filePath.replace(/\\/g, "/");
  const allowedRoute = "apps/web/src/app/api/responsibilities/[id]/route.ts";
  if (normalizedPath.endsWith(allowedRoute)) {
    const forbidden = /status\s*:\s*["']?(?:needs_you|satisfied|error)["']?/.test(content);
    return forbidden;
  }
  if (isAllowed(filePath)) return false;
  return true;
}

describe("Responsibility status guard", () => {
  it("finds no direct Responsibility.status updates outside finalizeRun and allowed PATCH", () => {
    const violations: string[] = [];
    const packagesDir = join(ROOT, "packages/core/src");
    const appsDir = join(ROOT, "apps");
    for (const base of [packagesDir, appsDir]) {
      try {
        for (const rel of walk(base, base === packagesDir ? "packages/core/src" : "apps")) {
          const full = join(base, rel);
          const content = readFileSync(full, "utf-8");
          if (hasResponsibilityStatusUpdate(content, rel)) violations.push(rel);
        }
      } catch (_) {
        // ignore missing apps
      }
    }
    expect(violations).toEqual([]);
  });
});
