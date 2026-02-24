import * as path from "path";

/**
 * Resolve a file:// evidence URI to an absolute path that must be inside baseDirAbs.
 * Returns null if the URI is invalid, contains "..", is outside baseDirAbs, or is not .png.
 * Caller should still resolve symlinks (fs.realpath) and re-check startsWith(baseDirAbs) before reading.
 */
export function resolveEvidenceFilePath(baseDirAbs: string, uri: string): string | null {
  if (!uri.startsWith("file://")) return null;
  const raw = uri.replace(/^file:\/\//, "").replace(/^\/\//, "");
  if (raw.includes("..")) return null;
  const resolved = path.resolve(raw);
  const baseResolved = path.resolve(baseDirAbs);
  if (!resolved.startsWith(baseResolved)) return null;
  if (!resolved.toLowerCase().endsWith(".png")) return null;
  return resolved;
}
