import { describe, it, expect } from "vitest";
import * as path from "path";
import { resolveEvidenceFilePath } from "./path";

const BASE = path.resolve(process.cwd(), ".evidence-test-dir");

describe("resolveEvidenceFilePath", () => {
  it("returns path when uri is inside base and ends with .png", () => {
    const uri = `file://${BASE}/page_snapshot-abc123-1.png`;
    const out = resolveEvidenceFilePath(BASE, uri);
    expect(out).toBe(path.resolve(`${BASE}/page_snapshot-abc123-1.png`));
  });

  it("returns null when uri contains ..", () => {
    const uri = `file://${BASE}/../etc/passwd.png`;
    expect(resolveEvidenceFilePath(BASE, uri)).toBeNull();
  });

  it("returns null when resolved path is outside base", () => {
    const uri = `file:///other/dir/file.png`;
    expect(resolveEvidenceFilePath(BASE, uri)).toBeNull();
  });

  it("returns null when uri is not file://", () => {
    expect(resolveEvidenceFilePath(BASE, "https://example.com/x.png")).toBeNull();
  });

  it("returns null when file is not .png", () => {
    const uri = `file://${BASE}/file.jpg`;
    expect(resolveEvidenceFilePath(BASE, uri)).toBeNull();
  });
});
