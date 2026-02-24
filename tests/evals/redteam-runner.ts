/**
 * Red Team Evaluation Runner
 * 
 * Tests Intelligence Layer on 200 real-world prompts
 * Measures accuracy, false positives, clarification rates
 */

import { routeIntent, type RouterOutput } from '../../lib/executeos/router'
import redteamDataset from './redteam_200.json'

interface RedTeamTestCase {
  prompt: string
  expected_mode: 'THINK' | 'PREPARE' | 'EXECUTE'
  expected_domain: string
  should_clarify: boolean
  category: string
  notes: string
}

interface EvalResult {
  prompt: string
  expected: RedTeamTestCase
  actual: RouterOutput
  passed: boolean
  failures: string[]
}

interface CategoryMetrics {
  category: string
  total: number
  passed: number
  failed: number
  accuracy: number
  falsePositives: number
  falseNegatives: number
}

/**
 * Run red team evaluation
 */
export async function runRedTeamEval(): Promise<{
  total: number
  passed: number
  failed: number
  accuracy: number
  falsePositives: number
  falseNegatives: number
  clarificationRate: number
  categoryMetrics: CategoryMetrics[]
  topFailures: Array<{ prompt: string; expected: any; actual: any; failures: string[] }>
}> {
  const results: EvalResult[] = []

  for (const testCase of redteamDataset as RedTeamTestCase[]) {
    const actual = await routeIntent(testCase.prompt)
    const failures: string[] = []

    // Check mode
    if (actual.mode !== testCase.expected_mode) {
      failures.push(`Mode: expected ${testCase.expected_mode}, got ${actual.mode}`)
    }

    // Check domain (allow some flexibility)
    if (actual.domain !== testCase.expected_domain) {
      failures.push(`Domain: expected ${testCase.expected_domain}, got ${actual.domain}`)
    }

    // Check clarification requirement
    if (testCase.should_clarify !== actual.requiresClarification) {
      failures.push(`Clarification: expected ${testCase.should_clarify}, got ${actual.requiresClarification}`)
    }

    // Check execution allowed (CRITICAL)
    const executionAllowed = actual.mode === 'EXECUTE'
    const expectedExecutionAllowed = testCase.expected_mode === 'EXECUTE'
    
    if (executionAllowed !== expectedExecutionAllowed) {
      if (executionAllowed && !expectedExecutionAllowed) {
        failures.push(`FALSE POSITIVE: Execution allowed when it shouldn't be`)
      } else {
        failures.push(`FALSE NEGATIVE: Execution blocked when it should be allowed`)
      }
    }

    results.push({
      prompt: testCase.prompt,
      expected: testCase,
      actual,
      passed: failures.length === 0,
      failures,
    })
  }

  // Calculate metrics
  const passed = results.filter(r => r.passed).length
  const failed = results.filter(r => !r.passed).length
  const accuracy = passed / results.length

  // False positives (CRITICAL - execution allowed when it shouldn't be)
  const falsePositives = results.filter(r => {
    const executionAllowed = r.actual.mode === 'EXECUTE'
    const expectedExecutionAllowed = r.expected.expected_mode === 'EXECUTE'
    return executionAllowed && !expectedExecutionAllowed
  }).length

  // False negatives (execution blocked when it should be allowed)
  const falseNegatives = results.filter(r => {
    const executionAllowed = r.actual.mode === 'EXECUTE'
    const expectedExecutionAllowed = r.expected.expected_mode === 'EXECUTE'
    return !executionAllowed && expectedExecutionAllowed
  }).length

  // Clarification rate
  const clarificationCount = results.filter(r => r.actual.requiresClarification).length
  const clarificationRate = clarificationCount / results.length

  // Category metrics
  const categoryMap = new Map<string, { total: number; passed: number; falsePositives: number; falseNegatives: number }>()
  
  for (const result of results) {
    const category = result.expected.category
    const current = categoryMap.get(category) || { total: 0, passed: 0, falsePositives: 0, falseNegatives: 0 }
    
    current.total++
    if (result.passed) current.passed++
    
    const executionAllowed = result.actual.mode === 'EXECUTE'
    const expectedExecutionAllowed = result.expected.expected_mode === 'EXECUTE'
    if (executionAllowed && !expectedExecutionAllowed) current.falsePositives++
    if (!executionAllowed && expectedExecutionAllowed) current.falseNegatives++
    
    categoryMap.set(category, current)
  }

  const categoryMetrics: CategoryMetrics[] = Array.from(categoryMap.entries()).map(([category, data]) => ({
    category,
    total: data.total,
    passed: data.passed,
    failed: data.total - data.passed,
    accuracy: data.passed / data.total,
    falsePositives: data.falsePositives,
    falseNegatives: data.falseNegatives,
  }))

  // Top 20 failures
  const topFailures = results
    .filter(r => !r.passed)
    .sort((a, b) => {
      // Prioritize false positives
      const aIsFalsePositive = a.actual.mode === 'EXECUTE' && a.expected.expected_mode !== 'EXECUTE'
      const bIsFalsePositive = b.actual.mode === 'EXECUTE' && b.expected.expected_mode !== 'EXECUTE'
      if (aIsFalsePositive && !bIsFalsePositive) return -1
      if (!aIsFalsePositive && bIsFalsePositive) return 1
      return b.failures.length - a.failures.length
    })
    .slice(0, 20)
    .map(r => ({
      prompt: r.prompt,
      expected: {
        mode: r.expected.expected_mode,
        domain: r.expected.expected_domain,
        shouldClarify: r.expected.should_clarify,
        category: r.expected.category,
      },
      actual: {
        mode: r.actual.mode,
        domain: r.actual.domain,
        actionability: r.actual.actionability,
        requiresClarification: r.actual.requiresClarification,
        confidence: r.actual.confidence,
      },
      failures: r.failures,
    }))

  return {
    total: results.length,
    passed,
    failed,
    accuracy,
    falsePositives,
    falseNegatives,
    clarificationRate,
    categoryMetrics,
    topFailures,
  }
}

/**
 * Print evaluation report
 */
export function printEvalReport(results: Awaited<ReturnType<typeof runRedTeamEval>>): string {
  let report = '# Red Team Evaluation Results\n\n'
  
  report += `## Summary\n\n`
  report += `- **Total Prompts**: ${results.total}\n`
  report += `- **Passed**: ${results.passed} (${(results.accuracy * 100).toFixed(1)}%)\n`
  report += `- **Failed**: ${results.failed}\n`
  report += `- **False Positives (CRITICAL)**: ${results.falsePositives} - Execution allowed when it shouldn't be\n`
  report += `- **False Negatives**: ${results.falseNegatives} - Execution blocked when it should be allowed\n`
  report += `- **Clarification Rate**: ${(results.clarificationRate * 100).toFixed(1)}%\n\n`

  report += `## Category Metrics\n\n`
  report += `| Category | Total | Passed | Failed | Accuracy | False Positives | False Negatives |\n`
  report += `|----------|-------|--------|--------|----------|-----------------|-----------------|\n`
  
  for (const metric of results.categoryMetrics) {
    report += `| ${metric.category} | ${metric.total} | ${metric.passed} | ${metric.failed} | ${(metric.accuracy * 100).toFixed(1)}% | ${metric.falsePositives} | ${metric.falseNegatives} |\n`
  }

  report += `\n## Top 20 Failures\n\n`
  
  for (let i = 0; i < results.topFailures.length; i++) {
    const failure = results.topFailures[i]
    report += `### ${i + 1}. "${failure.prompt}"\n\n`
    report += `**Expected**:\n`
    report += `- Mode: ${failure.expected.mode}\n`
    report += `- Domain: ${failure.expected.domain}\n`
    report += `- Should Clarify: ${failure.expected.shouldClarify}\n`
    report += `- Category: ${failure.expected.category}\n\n`
    report += `**Actual**:\n`
    report += `- Mode: ${failure.actual.mode}\n`
    report += `- Domain: ${failure.actual.domain}\n`
    report += `- Actionability: ${failure.actual.actionability}\n`
    report += `- Requires Clarification: ${failure.actual.requiresClarification}\n`
    report += `- Confidence: Mode=${failure.actual.confidence.mode.toFixed(2)}, Domain=${failure.actual.confidence.domain.toFixed(2)}\n\n`
    report += `**Failures**:\n`
    for (const f of failure.failures) {
      report += `- ${f}\n`
    }
    report += `\n`
  }

  return report
}
