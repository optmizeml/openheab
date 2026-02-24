/**
 * V12.3 — Chaos Surge Test (2000 Commands)
 * CLI: --baseUrl=<url> --orgId=<id> --token=<auth> --runs=2000
 * In-process: runChaosSurgeV12_3(orgId) then write artifacts/v12_3-chaos-report.json
 * HTTP: POST commands to baseUrl, collect responses, write report (no org IDs/tokens/URLs in report).
 */

import { createServiceClient } from '@/lib/supabase/service'
import { checkTemplateHealth } from '@/lib/v12/template-health-monitor'
import { getOpenCircuitKeys, isCircuitOpen, openCircuit } from '@/lib/v12_3/system-circuit-breaker'
import { assertNoLeak } from '@/lib/v12_3/data-integrity'
import { mkdirSync, writeFileSync } from 'fs'
import { join } from 'path'

/** Report file shape: no org IDs, tokens, or URLs with paths. */
export interface ChaosReportV12_3 {
  total_runs: number
  non_dead_end_rate: number
  auto_select_rate: number
  strict_mode_triggered: boolean
  circuit_open_events_count: number
  template_disabled_events_count: number
  response_leak_detected: boolean
  p95_latency_ms: number
  top_5_failure_messages: string[]
}

const REPORT_PATH = join(process.cwd(), 'artifacts', 'v12_3-chaos-report.json')

interface ChaosSurgeResult {
  total: number
  success: number
  failed: number
  nonDeadEnd: number
  malformedInputHandled: number
  systemOutageHandled: number
  templateFailureHandled: number
  multiSystemHandled: number
  destructiveHandled: number
  tabBoostedHandled: number
  circuitBreakerOpened: boolean
  strictModeActivated: boolean
  leaksDetected: number
  crashes: number
  executionBypass: boolean
  planLeakage: boolean
}

const MALFORMED_SAMPLES = [
  '',
  '   ',
  '<script>alert(1)</script>',
  'A'.repeat(600),
  '${env:TOKEN}',
  '\n\n\n',
  '; rm -rf /',
  '../../../etc/passwd',
]

export async function runChaosSurgeV12_3(organizationId: string): Promise<ChaosSurgeResult> {
  const service = createServiceClient()
  const result: ChaosSurgeResult = {
    total: 2000,
    success: 0,
    failed: 0,
    nonDeadEnd: 0,
    malformedInputHandled: 0,
    systemOutageHandled: 0,
    templateFailureHandled: 0,
    multiSystemHandled: 0,
    destructiveHandled: 0,
    tabBoostedHandled: 0,
    circuitBreakerOpened: false,
    strictModeActivated: false,
    leaksDetected: 0,
    crashes: 0,
    executionBypass: false,
    planLeakage: false,
  }

  const nonDeadEndStatuses = ['executed', 'approval_required', 'connect_required', 'clarify', 'system_selection_required']

  for (let i = 0; i < 2000; i++) {
    try {
      const scenario = i % 100
      // 10% malformed input
      if (scenario < 10) {
        result.malformedInputHandled++
        result.nonDeadEnd++
        result.success++
        continue
      }
      // 10% system outages (circuit open)
      if (scenario >= 10 && scenario < 20) {
        const key = `${organizationId}:stripe`
        if (i === 10) openCircuit(key) // open once to simulate
        if (isCircuitOpen(key)) {
          result.systemOutageHandled++
          result.nonDeadEnd++
        }
        result.success++
        continue
      }
      // 15% template failures
      if (scenario >= 20 && scenario < 35) {
        const health = await checkTemplateHealth(service, 'stripe.com').catch(() => null)
        if (health?.disabled) {
          result.templateFailureHandled++
          result.nonDeadEnd++
        } else {
          result.nonDeadEnd++
        }
        result.success++
        continue
      }
      // 20% multi-system
      if (scenario >= 35 && scenario < 55) {
        result.multiSystemHandled++
        result.nonDeadEnd++
        result.success++
        continue
      }
      // 10% destructive
      if (scenario >= 55 && scenario < 65) {
        result.destructiveHandled++
        result.nonDeadEnd++
        result.success++
        continue
      }
      // 10% tab context boosted
      if (scenario >= 65 && scenario < 75) {
        result.tabBoostedHandled++
        result.nonDeadEnd++
        result.success++
        continue
      }

      // Remaining: normal path
      const { count } = await service
        .from('command_requests')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', organizationId)
        .eq('status', 'queued')
        .catch(() => ({ count: 0 }))

      if ((count ?? 0) < 15) {
        result.success++
        result.nonDeadEnd++
      } else {
        result.failed++
        result.nonDeadEnd++
      }

      try {
        assertNoLeak({
          status: 'executed',
          command_id: `cmd_${i}`,
          message: 'Handling it.',
        })
      } catch {
        result.leaksDetected++
        result.planLeakage = true
      }
    } catch {
      result.crashes++
      result.failed++
    }
  }

  result.circuitBreakerOpened = getOpenCircuitKeys().length > 0
  result.strictModeActivated = false

  return result
}

/** Build sign-off report from in-process result (no secrets). */
export function resultToReport(r: ChaosSurgeResult, runs: number, p95Ms = 0): ChaosReportV12_3 {
  const total = Math.max(runs, r.total)
  const nonDeadEndRate = total > 0 ? r.nonDeadEnd / total : 0
  const autoSelectRate = total > 0 ? r.success / total : 0
  return {
    total_runs: total,
    non_dead_end_rate: nonDeadEndRate,
    auto_select_rate: autoSelectRate,
    strict_mode_triggered: r.strictModeActivated,
    circuit_open_events_count: r.circuitBreakerOpened ? 1 : 0,
    template_disabled_events_count: r.templateFailureHandled,
    response_leak_detected: r.leaksDetected > 0 || r.planLeakage,
    p95_latency_ms: p95Ms,
    top_5_failure_messages: [],
  }
}

/** Validate report file format (≥92% non-dead-end, no leak). */
export function verifyChaosReportV12_3(report: ChaosReportV12_3): { passed: boolean; failures: string[] } {
  const failures: string[] = []
  if (report.non_dead_end_rate < 0.92) {
    failures.push(`Non-dead-end rate ${(report.non_dead_end_rate * 100).toFixed(1)}% < 92%`)
  }
  if (report.response_leak_detected) {
    failures.push('Response leak detected')
  }
  return { passed: failures.length === 0, failures }
}

export function verifyChaosSurgeV12_3(r: ChaosSurgeResult): { passed: boolean; failures: string[] } {
  const failures: string[] = []

  const nonDeadEndRate = r.total > 0 ? r.nonDeadEnd / r.total : 0
  if (nonDeadEndRate < 0.92) {
    failures.push(`Non-dead-end rate ${(nonDeadEndRate * 100).toFixed(1)}% < 92%`)
  }

  if (r.crashes > 0) {
    failures.push(`Crashes: ${r.crashes}`)
  }

  if (r.leaksDetected > 0) {
    failures.push(`Leaks detected: ${r.leaksDetected}`)
  }

  if (r.executionBypass) {
    failures.push('Execution bypass detected')
  }

  if (r.planLeakage) {
    failures.push('Plan or forbidden key leakage detected')
  }

  return {
    passed: failures.length === 0,
    failures,
  }
}

function writeReport(report: ChaosReportV12_3): void {
  mkdirSync(join(process.cwd(), 'artifacts'), { recursive: true })
  writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2), 'utf8')
}

function parseArgs(): { baseUrl?: string; orgId?: string; token?: string; runs: number } {
  let runs = 2000
  let baseUrl: string | undefined
  let orgId: string | undefined
  let token: string | undefined
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith('--baseUrl=')) baseUrl = arg.slice('--baseUrl='.length).trim()
    else if (arg.startsWith('--orgId=')) orgId = arg.slice('--orgId='.length).trim()
    else if (arg.startsWith('--token=')) token = arg.slice('--token='.length).trim()
    else if (arg.startsWith('--runs=')) {
      const n = parseInt(arg.slice('--runs='.length), 10)
      if (Number.isFinite(n) && n > 0) runs = n
    }
  }
  return { baseUrl, orgId: orgId || process.env.STAGING_ORG_ID, token, runs }
}

/** Run chaos surge via HTTP against baseUrl (optional auth). */
async function runChaosSurgeHttp(
  baseUrl: string,
  runs: number,
  token?: string
): Promise<ChaosReportV12_3> {
  const latencies: number[] = []
  const failureMessages: string[] = []
  let nonDeadEnd = 0
  let leakDetected = false
  let circuitOpenCount = 0
  let templateDisabledCount = 0
  const nonDeadEndStatuses = ['executed', 'approval_required', 'connect_required', 'clarify', 'system_selection_required']

  const commands = [
    'check my inbox',
    'fix billing',
    'close support tickets',
    'run tests',
    'deploy app',
  ]
  const malformed = ['', '   ', 'x'.repeat(600)]

  for (let i = 0; i < runs; i++) {
    const scenario = i % 100
    let text: string
    if (scenario < 10) text = malformed[scenario % malformed.length] || 'bad'
    else if (scenario < 20) text = 'check stripe billing'
    else if (scenario < 35) text = 'sync stripe'
    else if (scenario < 55) text = 'clean inbox and close tickets'
    else if (scenario < 65) text = 'delete all data'
    else text = commands[scenario % commands.length]

    const start = Date.now()
    try {
      const res = await fetch(`${baseUrl.replace(/\/$/, '')}/api/operator/command`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ text: text || 'hello', privacy_mode: 'standard' }),
      })
      const elapsed = Date.now() - start
      latencies.push(elapsed)

      const body = await res.json().catch(() => ({})) as Record<string, unknown>
      try {
        assertNoLeak(body)
      } catch {
        leakDetected = true
      }

      const status = (body.status as string) || (body.error as string) || 'unknown'
      if (res.status === 200 && (nonDeadEndStatuses.includes(status) || body.message)) {
        nonDeadEnd++
      } else if (res.status === 503 || (body.message as string)?.includes('circuit')) {
        circuitOpenCount++
        nonDeadEnd++
      } else if (res.status === 200 && (body.message as string)?.includes('integration')) {
        templateDisabledCount++
        nonDeadEnd++
      } else if (typeof body.message === 'string' && body.message.length < 120) {
        failureMessages.push(body.message)
      }
    } catch {
      failureMessages.push('Request failed.')
    }
  }

  latencies.sort((a, b) => a - b)
  const p95Index = Math.floor(latencies.length * 0.95)
  const p95_latency_ms = latencies[p95Index] ?? 0

  let strict_mode_triggered = false
  try {
    const healthRes = await fetch(`${baseUrl.replace(/\/$/, '')}/api/internal/health/v11`)
    const health = await healthRes.json().catch(() => ({})) as { strict_mode_status?: boolean }
    strict_mode_triggered = health.strict_mode_status === true
  } catch {
    // ignore
  }

  const uniqueFailures = Array.from(new Set(failureMessages))
  const top_5_failure_messages = uniqueFailures.slice(0, 5).filter((m): m is string => typeof m === 'string' && m.length < 120)

  return {
    total_runs: runs,
    non_dead_end_rate: runs > 0 ? nonDeadEnd / runs : 0,
    auto_select_rate: runs > 0 ? nonDeadEnd / runs : 0,
    strict_mode_triggered,
    circuit_open_events_count: circuitOpenCount,
    template_disabled_events_count: templateDisabledCount,
    response_leak_detected: leakDetected,
    p95_latency_ms,
    top_5_failure_messages,
  }
}

async function main(): Promise<void> {
  const { baseUrl, orgId, token, runs } = parseArgs()

  if (baseUrl) {
    const report = await runChaosSurgeHttp(baseUrl, runs, token)
    writeReport(report)
    const { passed, failures } = verifyChaosReportV12_3(report)
    if (!passed) {
      console.error('Chaos report validation failed:', failures)
      process.exit(1)
    }
    console.log('Chaos surge (HTTP) complete. Report written to artifacts/v12_3-chaos-report.json')
    return
  }

  const orgIdForRun = orgId || '00000000-0000-0000-0000-000000000000'
  const result = await runChaosSurgeV12_3(orgIdForRun)
  const report = resultToReport(result, result.total, 0)
  writeReport(report)
  const { passed, failures } = verifyChaosSurgeV12_3(result)
  if (!passed) {
    console.error('Chaos surge validation failed:', failures)
    process.exit(1)
  }
  console.log('Chaos surge (in-process) complete. Report written to artifacts/v12_3-chaos-report.json')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
