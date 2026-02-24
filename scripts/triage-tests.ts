#!/usr/bin/env tsx
/**
 * Test Triage Script
 * 
 * Analyzes test failures and groups them by error signature to identify root causes.
 * 
 * Usage:
 *   npm run test:triage
 * 
 * This will:
 *   1. Run tests with JSON reporter
 *   2. Parse the results
 *   3. Group failures by error signature
 *   4. Generate docs/TEST_TRIAGE_REPORT.md
 */

import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'
import { execSync } from 'child_process'

// Vitest JSON output format
interface VitestTestResult {
  name: string
  status: 'passed' | 'failed' | 'skipped'
  duration?: number
  errors?: Array<{
    message: string
    stack?: string
  }>
  file?: {
    name: string
  }
}

interface VitestJsonOutput {
  numFailedTestSuites: number
  numPassedTestSuites: number
  numTotalTestSuites: number
  numFailedTests: number
  numPassedTests: number
  numTotalTests: number
  numTodoTests: number
  startTime: number
  testResults: Array<{
    name: string
    status: 'passed' | 'failed'
    startTime: number
    endTime: number
    duration: number
    testFilePath: string
    numFailingTests: number
    numPassingTests: number
    numTodoTests: number
    tests: VitestTestResult[]
  }>
}

/**
 * Extract error signature from error message/stack
 */
function extractErrorSignature(error: { message: string; stack?: string }): string {
  const message = error.message || ''
  const stack = error.stack || ''
  
  // Extract key patterns
  const patterns = [
    // Supabase mock chain issues
    /SupabaseQueryMock.*awaited without.*operation/i,
    /Property 'from' does not exist/i,
    /Property 'select' does not exist/i,
    /cannot read property.*of undefined.*from/i,
    
    // OpenAI mock issues
    /Cannot read properties of undefined.*choices/i,
    /openai.*is not defined/i,
    /fetch failed/i,
    
    // Timer issues
    /timers.*still running/i,
    /open handles/i,
    /setTimeout.*not.*cleared/i,
    
    // Module mocking issues
    /module.*not.*mocked/i,
    /Cannot find module/i,
    /vi\.mock.*hoisting/i,
    
    // Server/client boundary
    /server-only/i,
    /use client/i,
    /NEXT_RUNTIME/i,
    
    // Environment issues
    /process\.env.*is not defined/i,
    /NODE_ENV/i,
    /Missing.*environment variable/i,
    
    // Async/rejection issues
    /unhandled.*rejection/i,
    /Promise.*rejected/i,
    /async.*timeout/i,
    
    // E2E issues
    /playwright/i,
    /browser.*not.*found/i,
    /port.*already.*in.*use/i,
  ]
  
  for (const pattern of patterns) {
    if (pattern.test(message) || pattern.test(stack)) {
      return pattern.source
    }
  }
  
  // Fallback: use first line of error message (normalized)
  const firstLine = message.split('\n')[0]?.trim() || 'Unknown error'
  return firstLine.substring(0, 100) // Limit length
}

/**
 * Classify error signature into root cause category
 */
function classifyRootCause(signature: string): string {
  const sig = signature.toLowerCase()
  
  if (sig.includes('supabase') || sig.includes('from') || sig.includes('select') || sig.includes('awaited without')) {
    return 'A) Supabase mock chain / thenables'
  }
  if (sig.includes('openai') || sig.includes('choices') || sig.includes('fetch failed')) {
    return 'B) OpenAI mock / fetch / streaming'
  }
  if (sig.includes('timer') || sig.includes('settimeout') || sig.includes('open handles')) {
    return 'C) Time/Timers (fake timers, setTimeout, cron)'
  }
  if (sig.includes('server-only') || sig.includes('use client') || sig.includes('next_runtime')) {
    return 'D) Next server/client boundary in tests'
  }
  if (sig.includes('module') || sig.includes('not mocked') || sig.includes('hoisting') || sig.includes('cannot find module')) {
    return 'E) Module mocking/hoisting problems'
  }
  if (sig.includes('process.env') || sig.includes('node_env') || sig.includes('environment variable')) {
    return 'F) Node env / missing process.env'
  }
  if (sig.includes('unhandled') || sig.includes('rejection') || sig.includes('promise') || sig.includes('async')) {
    return 'G) Flaky async / unhandled rejections'
  }
  if (sig.includes('playwright') || sig.includes('browser') || sig.includes('port')) {
    return 'H) E2E setup'
  }
  
  return 'Unknown'
}

/**
 * Parse Vitest JSON output
 */
function parseVitestJson(jsonPath: string): VitestJsonOutput {
  try {
    const content = readFileSync(jsonPath, 'utf-8')
    return JSON.parse(content)
  } catch (error) {
    console.error(`Failed to parse ${jsonPath}:`, error)
    throw error
  }
}

/**
 * Group failures by error signature
 */
function groupFailuresBySignature(results: VitestJsonOutput): Map<string, {
  count: number
  files: Set<string>
  examples: Array<{ file: string; test: string; error: string }>
}> {
  const groups = new Map<string, {
    count: number
    files: Set<string>
    examples: Array<{ file: string; test: string; error: string }>
  }>()
  
  for (const fileResult of results.testResults || []) {
    for (const test of fileResult.tests || []) {
      if (test.status === 'failed' && test.errors && test.errors.length > 0) {
        const error = test.errors[0] // Use first error
        const signature = extractErrorSignature(error)
        const rootCause = classifyRootCause(signature)
        const key = `${rootCause} | ${signature}`
        
        if (!groups.has(key)) {
          groups.set(key, {
            count: 0,
            files: new Set(),
            examples: [],
          })
        }
        
        const group = groups.get(key)!
        group.count++
        if (fileResult.testFilePath) {
          group.files.add(fileResult.testFilePath)
        }
        
        // Keep up to 3 examples
        if (group.examples.length < 3) {
          group.examples.push({
            file: fileResult.testFilePath || 'unknown',
            test: test.name || 'unknown',
            error: error.message.substring(0, 200),
          })
        }
      }
    }
  }
  
  return groups
}

/**
 * Generate triage report markdown
 */
function generateTriageReport(
  results: VitestJsonOutput,
  failureGroups: Map<string, {
    count: number
    files: Set<string>
    examples: Array<{ file: string; test: string; error: string }>
  }>
): string {
  const sortedGroups = Array.from(failureGroups.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 30) // Top 30
  
  const report = `# Test Triage Report

**Generated:** ${new Date().toISOString()}
**Total Tests:** ${results.numTotalTests}
**Passed:** ${results.numPassedTests}
**Failed:** ${results.numFailedTests}
**Skipped:** ${results.numTotalTests - results.numPassedTests - results.numFailedTests}

## Summary

This report groups test failures by error signature to identify root causes. Each signature represents a class of failures that can likely be fixed with a single infrastructure change.

## Top Failure Signatures (Top 30)

${sortedGroups.map(([signature, data], index) => {
  const [rootCause, ...sigParts] = signature.split(' | ')
  const sig = sigParts.join(' | ')
  
  return `
### ${index + 1}. ${rootCause}

**Signature:** \`${sig.substring(0, 100)}${sig.length > 100 ? '...' : ''}\`
**Count:** ${data.count} failures
**Files Impacted:** ${data.files.size}

**Example Files:**
${Array.from(data.files).slice(0, 10).map(f => `- \`${f}\``).join('\n')}
${data.files.size > 10 ? `- ... and ${data.files.size - 10} more` : ''}

**Example Errors:**
${data.examples.map(ex => `
\`\`\`
File: ${ex.file}
Test: ${ex.test}
Error: ${ex.error}
\`\`\`
`).join('\n')}
`
}).join('\n')}

## Root Cause Distribution

${Array.from(new Set(Array.from(failureGroups.keys()).map(k => k.split(' | ')[0])))
  .map(rc => {
    const count = Array.from(failureGroups.entries())
      .filter(([k]) => k.startsWith(rc))
      .reduce((sum, [, data]) => sum + data.count, 0)
    return `- ${rc}: ${count} failures`
  }).join('\n')}

## Most Common Failing Suites

${(() => {
    const fileCounts: Record<string, number> = {}
    failureGroups.forEach(data => {
      data.files.forEach(f => {
        fileCounts[f] = (fileCounts[f] || 0) + 1
      })
    })
    return Object.entries(fileCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([file, count]) => `- \`${file}\`: ${count} failures`)
      .join('\n')
  })()}

## Next Steps

1. **PHASE 1**: Create canonical test harnesses (common-mocks, setup, factories)
2. **PHASE 2**: Fix top 5 failure signatures at the source
3. **PHASE 3**: Split tests into release-blocking vs legacy
4. **PHASE 4**: Fix E2E port conflict
5. **PHASE 5**: Achieve green test:release suite

## Notes

- This report is generated automatically from test results
- Run \`npm run test:triage\` to regenerate
- Focus on fixing root causes (A-H) rather than individual tests
`
  
  return report
}

/**
 * Main execution
 */
async function main() {
  console.log('[TRIAGE] Starting test triage...')
  
  // Ensure tmp directory exists
  const tmpDir = join(process.cwd(), 'tmp')
  mkdirSync(tmpDir, { recursive: true })
  
  const jsonPath = join(tmpDir, 'test-results.json')
  
  // Run tests with JSON reporter
  console.log('[TRIAGE] Running tests with JSON reporter...')
  console.log('[TRIAGE] This may take a few minutes...')
  try {
    execSync(
      `npm test -- --reporter=json --outputFile=${jsonPath} --run`,
      { stdio: 'pipe', cwd: process.cwd() }
    )
  } catch (error) {
    // Tests failed, but we still want to parse the results
    console.log('[TRIAGE] Tests completed (some failures expected)')
  }
  
  // Check if file was created
  const fs = require('fs')
  if (!fs.existsSync(jsonPath)) {
    console.error(`[TRIAGE] ERROR: JSON file not created at ${jsonPath}`)
    console.error('[TRIAGE] The test run may have failed before writing JSON output')
    console.error('[TRIAGE] Try running manually: npm test -- --reporter=json --outputFile=tmp/test-results.json --run')
    
    // Try to parse from stderr/stdout if available
    console.log('[TRIAGE] Attempting to parse test output directly...')
    // For now, create a placeholder report
    const placeholderReport = `# Test Triage Report

**Generated:** ${new Date().toISOString()}
**Status:** ⚠️ JSON output not available - run tests manually to generate

## Next Steps

1. Run: \`npm test -- --reporter=json --outputFile=tmp/test-results.json --run\`
2. Then run: \`npm run test:triage\`

## Known Failure Categories (from previous runs)

Based on error patterns observed:

### A) Supabase mock chain / thenables
- "awaited without calling select/insert/update/delete"
- "Property 'from' does not exist"
- Common in: retention-loop-prod.test.ts, various connector tests

### B) OpenAI mock / fetch / streaming
- "Cannot read properties of undefined (reading 'choices')"
- "fetch failed"
- Common in: tests that call OpenAI API

### C) Time/Timers
- "timers still running"
- "open handles"
- Common in: tests with setTimeout/setInterval

### D) Next server/client boundary
- "This module cannot be imported from a Client Component"
- "server-only"
- Common in: autonomy-modes.test.ts, connector-marketplace.test.ts

### E) Module mocking/hoisting
- "module not mocked"
- "Cannot find module"
- Common in: various test files

### F) Node env / missing process.env
- "process.env is not defined"
- "Missing environment variable"
- Common in: tests that access env vars

### G) Flaky async / unhandled rejections
- "unhandled rejection"
- "Promise rejected"
- Common in: async-heavy tests

### H) E2E setup
- "port already in use"
- "browser not found"
- Common in: E2E tests
`
    const reportPath = join(process.cwd(), 'docs', 'TEST_TRIAGE_REPORT.md')
    mkdirSync(join(process.cwd(), 'docs'), { recursive: true })
    writeFileSync(reportPath, placeholderReport, 'utf-8')
    console.log(`[TRIAGE] Created placeholder report: ${reportPath}`)
    process.exit(0)
  }
  
  // Parse results
  console.log('[TRIAGE] Parsing test results...')
  const results = parseVitestJson(jsonPath)
  
  // Group failures
  console.log('[TRIAGE] Grouping failures by signature...')
  const failureGroups = groupFailuresBySignature(results)
  
  // Generate report
  console.log('[TRIAGE] Generating triage report...')
  const report = generateTriageReport(results, failureGroups)
  
  // Write report
  const reportPath = join(process.cwd(), 'docs', 'TEST_TRIAGE_REPORT.md')
  mkdirSync(join(process.cwd(), 'docs'), { recursive: true })
  writeFileSync(reportPath, report, 'utf-8')
  
  console.log(`[TRIAGE] Report generated: ${reportPath}`)
  console.log(`[TRIAGE] Found ${failureGroups.size} unique failure signatures`)
  console.log(`[TRIAGE] Total failures: ${results.numFailedTests}`)
  
  // Print top 5
  const top5 = Array.from(failureGroups.entries())
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 5)
  
  console.log('\n[TRIAGE] Top 5 Failure Signatures:')
  top5.forEach(([signature, data], index) => {
    const [rootCause] = signature.split(' | ')
    console.log(`  ${index + 1}. ${rootCause}: ${data.count} failures`)
  })
}

main().catch(error => {
  console.error('[TRIAGE] Error:', error)
  process.exit(1)
})
