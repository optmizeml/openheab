import * as fs from "fs/promises";
import * as path from "path";
import * as crypto from "crypto";

const EVIDENCE_DIR = process.env.EVIDENCE_STORAGE_DIR ?? path.join(process.cwd(), ".evidence");

export interface SaveEvidenceBlobResult {
  uri: string;
  sha256: string;
}

/**
 * Save a base64-encoded blob (e.g. screenshot) to disk (dev) or future S3.
 * Returns file URI and sha256 hash for integrity.
 */
export async function saveEvidenceBlob(
  type: string,
  base64: string,
  ext: string
): Promise<SaveEvidenceBlobResult> {
  const buf = Buffer.from(base64, "base64");
  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  const name = `${type}-${sha256.slice(0, 16)}-${Date.now()}.${ext}`;
  const dir = EVIDENCE_DIR;
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, name);
  await fs.writeFile(filePath, buf);
  const uri = `file://${path.resolve(filePath)}`;
  return { uri, sha256 };
}
