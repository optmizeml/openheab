/**
 * Run a single Vitest shard for CI.
 * Usage: SHARD_INDEX=0 SHARD_TOTAL=4 npx tsx scripts/run-vitest-shard.ts
 * Or: npx tsx scripts/run-vitest-shard.ts 0 4
 * In CI: writes tmp/ci-shard-<index>.json for artifact upload.
 */
import { spawnSync } from 'child_process'
import { readdirSync, statSync, mkdirSync } from 'fs'
import { join } from 'path'

const shardIndex = parseInt(process.env.SHARD_INDEX ?? process.argv[2] ?? '0', 10)
const shardTotal = parseInt(process.env.SHARD_TOTAL ?? process.argv[3] ?? '1', 10)

if (shardTotal < 1 || shardIndex < 0 || shardIndex >= shardTotal) {
  console.error('Invalid SHARD_INDEX or SHARD_TOTAL')
  process.exit(1)
}

function collectTestFiles(dir: string, base = dir): string[] {
  const files: string[] = []
  try {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name)
      const stat = statSync(full)
      if (stat.isDirectory() && !name.startsWith('.') && name !== 'node_modules' && name !== 'e2e') {
        files.push(...collectTestFiles(full, base))
      } else if (stat.isFile() && (name.endsWith('.test.ts') || name.endsWith('.test.tsx'))) {
        files.push(full)
      }
    }
  } catch {
    // ignore
  }
  return files
}

const root = process.cwd()
const testsDir = join(root, 'tests')
const allFiles = collectTestFiles(testsDir).sort()
const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0
  return h >>> 0
}
const shardFiles = allFiles.filter((f) => hash(f) % shardTotal === shardIndex)

if (shardFiles.length === 0) {
  console.log(`Shard ${shardIndex + 1}/${shardTotal}: no files in this shard`)
  process.exit(0)
}

console.log(`Shard ${shardIndex + 1}/${shardTotal}: ${shardFiles.length} files`)
const isCI = process.env.CI === 'true' || process.env.CI === '1'
const tmpDir = join(root, 'tmp')
if (isCI) mkdirSync(tmpDir, { recursive: true })
const args = ['vitest', 'run', ...shardFiles]
if (isCI) {
  args.push('--reporter=json', `--outputFile=${join(tmpDir, `ci-shard-${shardIndex}.json`)}`)
} else {
  args.push('--reporter=default')
}
const result = spawnSync('npx', args, {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, NODE_OPTIONS: process.env.NODE_OPTIONS || '--max-old-space-size=4096' },
})
process.exit(result.status ?? 1)
