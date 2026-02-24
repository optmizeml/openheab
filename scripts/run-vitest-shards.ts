#!/usr/bin/env tsx
/**
 * V14.1/V14.2/V14.3/V14.3.1 — Deterministic test sharding for ship:check / CI.
 * C2 runs truly single-process (no pool, maxWorkers=1) with retry on worker exit or OOM exit codes.
 * Usage:
 *   tsx scripts/run-vitest-shards.ts [mode]
 *   mode: "core" (A+E), "launch" (A+B+C1+C2+D+E), or "shard:X". Default: launch.
 */

import { spawnSync } from 'child_process'
import os from 'os'

const maxWorkers = process.env.VITEST_MAX_WORKERS ?? '2'
const poolEnv = process.env.VITEST_POOL ?? 'threads'

const totalGb = os.totalmem() / 1024 / 1024 / 1024
const isLowMemory = totalGb < 12

const OOM_EXIT_CODES = [137, 134, 143]

type ShardDef = {
  name: string
  patterns: string[]
  maxWorkers?: number
  minWorkers?: number
  pool?: 'threads' | 'forks'
  isolate?: boolean
  singleThread?: boolean
  noThreads?: boolean
  environment?: 'node' | 'jsdom'
  sequenceConcurrent?: boolean
  retryOnWorkerExit?: boolean
}

const SHARDS: Record<string, ShardDef> = {
  A: {
    name: 'build & invariant gates',
    patterns: [
      'tests/build/no-cookies-at-import.test.ts',
      'tests/build/shard-runner-contract.test.ts',
      'tests/v12_3/security-global-sweep.test.ts',
      'tests/execution/safe-execute-correlation.test.ts',
      'tests/cron/orchestrator-no-cookies.test.ts',
    ],
  },
  B: {
    name: 'V13/V14 growth loops',
    patterns: ['tests/v13_5/', 'tests/v13_6/', 'tests/v13_7/', 'tests/v13_8/'],
  },
  C1: {
    name: 'Jarvis UI & stream wiring',
    patterns: ['tests/jarvis-v13_9/', 'tests/jarvis-v13_10/'],
    maxWorkers: 1,
    isolate: true,
  },
  C2: {
    name: 'Trust router heavy suite',
    patterns: ['tests/trust/'],
    maxWorkers: 1,
    minWorkers: 1,
    isolate: true,
    noThreads: true,
    sequenceConcurrent: false,
    retryOnWorkerExit: true,
  },
  D: {
    name: 'Public contracts',
    patterns: ['tests/public/reputation.test.ts', 'tests/public/protocol-gravity.test.ts'],
  },
  E: {
    name: 'Assist + pricing',
    patterns: ['tests/assist/', 'tests/ui/pricing-enterprise.test.tsx'],
  },
}

const CORE_SHARDS = ['A', 'E']
const LAUNCH_SHARDS = ['A', 'B', 'C1', 'C2', 'D', 'E']

export { SHARDS, LAUNCH_SHARDS, CORE_SHARDS }

function buildArgs(
  shard: ShardDef,
  key: string,
  isRetry: boolean
): { args: string[]; env: Record<string, string> } {
  const useSingleProcess =
    isRetry && shard.retryOnWorkerExit ? true : shard.noThreads ?? false
  const workers = useSingleProcess
    ? 1
    : (isRetry && shard.retryOnWorkerExit ? 1 : shard.maxWorkers ?? (parseInt(maxWorkers, 10) || 2))
  const minW = useSingleProcess ? 1 : (shard.minWorkers ?? 1)
  const sequenceConcurrent =
    isRetry && shard.retryOnWorkerExit ? false : shard.sequenceConcurrent
  const isolate = shard.isolate ?? false

  const args = ['vitest', 'run', ...shard.patterns]

  if (useSingleProcess) {
    args.push('--maxWorkers=1', '--minWorkers=1')
    args.push('--no-file-parallelism')
    args.push('--sequence.concurrent=false')
    if (isolate) args.push('--isolate')
  } else {
    const pool: 'threads' | 'forks' =
      (shard.pool ?? (poolEnv as 'threads' | 'forks') ?? 'threads') as 'threads' | 'forks'
    args.push(`--pool=${pool}`, `--maxWorkers=${workers}`, `--minWorkers=${minW}`)
    if (isolate) args.push('--isolate')
    if (shard.singleThread) args.push('--no-file-parallelism')
    if (sequenceConcurrent === false) args.push('--sequence.concurrent=false')
  }

  if (shard.environment) args.push('--environment', shard.environment)

  const env: Record<string, string> = {
    ...process.env,
    VITEST_MAX_WORKERS: String(workers),
  }
  if (useSingleProcess) {
    delete env.VITEST_POOL
  } else {
    const pool: 'threads' | 'forks' =
      (shard.pool ?? (poolEnv as 'threads' | 'forks') ?? 'threads') as 'threads' | 'forks'
    env.VITEST_POOL = pool
  }
  if (key === 'C2' && !(process.env.NODE_OPTIONS ?? '').includes('max-old-space-size')) {
    const existing = (process.env.NODE_OPTIONS ?? '').trim()
    env.NODE_OPTIONS = existing ? `${existing} --max-old-space-size=8192` : '--max-old-space-size=8192'
  }
  return { args, env }
}

function runShard(key: string): boolean {
  const start = Date.now()
  let shard = SHARDS[key]
  if (!shard) {
    console.error(`Unknown shard: ${key}`)
    return false
  }

  if (key === 'C2' && isLowMemory) {
    shard = { ...shard, noThreads: true, sequenceConcurrent: false }
  }

  const captureOutput = !!shard.retryOnWorkerExit
  const firstRun = buildArgs(shard, key, false)
  if (key === 'C2' && shard.noThreads) {
    console.log('C2: single-process mode (no pool, maxWorkers=1)\n')
  }
  let result = spawnSync('npx', firstRun.args, {
    cwd: process.cwd(),
    stdio: captureOutput ? 'pipe' : 'inherit',
    env: { ...process.env, ...firstRun.env },
    encoding: captureOutput ? 'utf-8' : undefined,
  })

  const out = captureOutput
    ? String(result.stdout ?? '') + String(result.stderr ?? '')
    : ''
  const workerExit =
    /Worker exited unexpectedly/i.test(out) ||
    /Worker terminated due to reaching memory limit/i.test(out) ||
    /ERR_WORKER_OUT_OF_MEMORY/i.test(out)
  const oomExitCode =
    result.status != null && OOM_EXIT_CODES.includes(result.status)

  const shouldRetry =
    shard.retryOnWorkerExit &&
    result.status !== 0 &&
    (workerExit || oomExitCode)

  if (shouldRetry) {
    console.log(
      '\n▶ C2: retrying once with strict single-process flags (no pool, maxWorkers=1, --no-file-parallelism, --sequence.concurrent=false, --isolate)\n'
    )
    const retry = buildArgs(shard, key, true)
    result = spawnSync('npx', retry.args, {
      cwd: process.cwd(),
      stdio: 'inherit',
      env: { ...process.env, ...retry.env },
    })
    if (result.status !== 0) {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1)
      console.log(`Shard ${key}: elapsed ${elapsed}s, exit code ${result.status ?? 'null'}`)
      return false
    }
    const elapsed = ((Date.now() - start) / 1000).toFixed(1)
    console.log(`Shard ${key}: elapsed ${elapsed}s, exit code 0\n`)
    return true
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1)
  const code = result.status ?? 'null'
  console.log(`Shard ${key}: elapsed ${elapsed}s, exit code ${code}`)
  return result.status === 0
}

function main() {
  const mode = (process.argv[2] ?? 'launch').toLowerCase()
  let keys: string[]

  if (mode === 'core') {
    keys = CORE_SHARDS
  } else if (mode === 'launch') {
    keys = LAUNCH_SHARDS
  } else if (mode.startsWith('shard:')) {
    const letter = mode.slice(6).toUpperCase()
    if (!SHARDS[letter]) {
      console.error(`Unknown shard: ${letter}. Use A, B, C1, C2, D, or E.`)
      process.exit(1)
    }
    keys = [letter]
  } else {
    console.error(
      'Usage: tsx scripts/run-vitest-shards.ts [core|launch|shard:A|shard:B|shard:C1|shard:C2|shard:D|shard:E]'
    )
    process.exit(1)
  }

  console.log(
    `\n▶ run-vitest-shards (mode=${mode}, defaultMaxWorkers=${maxWorkers}${isLowMemory ? ', low-memory mode' : ''})\n`
  )
  for (const key of keys) {
    const shard = SHARDS[key]
    console.log(`▶ Shard ${key} — ${shard.name}`)
    if (runShard(key)) {
      console.log(`✅ Shard ${key} passed\n`)
    } else {
      console.error(`❌ Shard ${key} failed`)
      process.exit(1)
    }
  }
  console.log('✅ all shards passed')
  process.exit(0)
}

const isEntry = typeof process !== 'undefined' && process.argv[1]?.includes('run-vitest-shards')
if (isEntry) main()
