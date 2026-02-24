#!/usr/bin/env node
/**
 * Test Failure Report Generator
 * 
 * Runs tests and categorizes failures into actionable buckets.
 */

import { execSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'

interface TestFailure {
  file: string
  test: string
  error: string
  category: string
}

const categories = {
  SUPABASE_MOCK: 'A) Supabase mock chain issues',
  LLM_MOCK: 'B) OpenAI/LLM mock issues',
  CANONICAL_TYPES: 'C) Canonical type mismatches',
  TIMEOUT_FLAKY: 'D) Timeouts/flaky async',
  ENV_FLAGS: 'E) Env/feature flags in tests',
  OTHER: 'F) Other',
}

function categorizeFailure(test: string, error: string): string {
  const errorLower = error.toLowerCase()
  const testLower = test.toLowerCase()

  // Supabase mock issues
  if (
    errorLower.includes('supabase.from') ||
    errorLower.includes('supabase.from(...)') ||
    errorLower.includes('is not a function') ||
    errorLower.includes('cannot read properties') ||
    errorLower.includes('querychain') ||
    errorLower.includes('mockresolvedvalue') ||
    errorLower.includes('mockimplementation')
  ) {
    return categories.SUPABASE_MOCK
  }

  // LLM/OpenAI mock issues
  if (
    errorLower.includes('choices') ||
    errorLower.includes('openai') ||
    errorLower.includes('chat.completions') ||
    errorLower.includes('anthropic') ||
    errorLower.includes('llm') ||
    errorLower.includes('model') ||
    errorLower.includes('api key')
  ) {
    return categories.LLM_MOCK
  }

  // Canonical type issues
  if (
    errorLower.includes('canonical') ||
    errorLower.includes('type') && errorLower.includes('mismatch') ||
    errorLower.includes('eventkind') ||
    errorLower.includes('executionplan') ||
    errorLower.includes('routeroutput') ||
    errorLower.includes('deprecated')
  ) {
    return categories.CANONICAL_TYPES
  }

  // Timeout/flaky
  if (
    errorLower.includes('timeout') ||
    errorLower.includes('timed out') ||
    errorLower.includes('exceeded') ||
    errorLower.includes('flaky') ||
    errorLower.includes('intermittent')
  ) {
    return categories.TIMEOUT_FLAKY
  }

  // Env/feature flags
  if (
    errorLower.includes('env') ||
    errorLower.includes('environment') ||
    errorLower.includes('process.env') ||
    errorLower.includes('feature flag') ||
    errorLower.includes('missing') && errorLower.includes('variable')
  ) {
    return categories.ENV_FLAGS
  }

  return categories.OTHER
}

function extractFailures(output: string): TestFailure[] {
  const failures: TestFailure[] = []
  const lines = output.split('\n')

  let currentFile = ''
  let currentTest = ''
  let currentError: string[] = []
  let inError = false
  let inFailureBlock = false

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // Detect test file (format: "❯ tests/file.test.ts")
    if (line.includes('❯') && line.includes('.test.ts')) {
      const match = line.match(/❯\s+(tests\/[^\s]+\.test\.ts)/)
      if (match) {
        currentFile = match[1]
        inFailureBlock = false
      }
    }

    // Detect test name (format: "❯ tests/file.test.ts > Suite > Test")
    if (line.includes('❯') && line.includes('>') && currentFile) {
      const match = line.match(/❯\s+[^>]+>\s+(.+)/)
      if (match) {
        currentTest = match[1].trim()
        currentError = []
        inError = false
        inFailureBlock = false
      }
    }

    // Detect FAIL marker
    if (line.includes('FAIL') && currentFile && currentTest) {
      inFailureBlock = true
      inError = true
      currentError = [line]
    }

    // Collect error lines
    if (inError && inFailureBlock) {
      if (line.trim() && !line.match(/^\s*─+\s*$/) && !line.match(/^\s*$/) && !line.includes('Test Files') && !line.includes('Tests ')) {
        currentError.push(line)
      }
      
      // End error block on empty line after error or on next test/file
      if ((line.trim() === '' && currentError.length > 1) || 
          (line.includes('❯') && currentError.length > 0)) {
        if (currentFile && currentTest && currentError.length > 0) {
          failures.push({
            file: currentFile,
            test: currentTest,
            error: currentError.join('\n').trim(),
            category: categorizeFailure(currentTest, currentError.join('\n')),
          })
        }
        inError = false
        currentError = []
        inFailureBlock = false
      }
    }
  }

  // Handle last error if any
  if (currentFile && currentTest && currentError.length > 0) {
    failures.push({
      file: currentFile,
      test: currentTest,
      error: currentError.join('\n').trim(),
      category: categorizeFailure(currentTest, currentError.join('\n')),
    })
  }

  return failures
}

function generateReport(failures: TestFailure[]): string {
  const byCategory: Record<string, TestFailure[]> = {}
  const byFile: Record<string, number> = {}
  const byError: Record<string, number> = {}

  for (const failure of failures) {
    // Count by category
    if (!byCategory[failure.category]) {
      byCategory[failure.category] = []
    }
    byCategory[failure.category].push(failure)

    // Count by file
    byFile[failure.file] = (byFile[failure.file] || 0) + 1

    // Count by error message (first line only)
    const errorFirstLine = failure.error.split('\n')[0]
    byError[errorFirstLine] = (byError[errorFirstLine] || 0) + 1
  }

  let report = `# Test Failures Dashboard\n\n`
  report += `**Generated**: ${new Date().toISOString()}\n\n`
  report += `## Summary\n\n`
  report += `- **Total Failures**: ${failures.length}\n`
  report += `- **Total Categories**: ${Object.keys(byCategory).length}\n`
  report += `- **Total Files**: ${Object.keys(byFile).length}\n\n`

  report += `## Failures by Category\n\n`
  const sortedCategories = Object.entries(byCategory).sort((a, b) => b[1].length - a[1].length)
  for (const [category, categoryFailures] of sortedCategories) {
    report += `### ${category}\n\n`
    report += `**Count**: ${categoryFailures.length}\n\n`
    report += `**Files Affected**: ${new Set(categoryFailures.map(f => f.file)).size}\n\n`
  }

  report += `## Top Failing Files\n\n`
  const sortedFiles = Object.entries(byFile).sort((a, b) => b[1] - a[1])
  for (const [file, count] of sortedFiles.slice(0, 20)) {
    report += `- \`${file}\`: ${count} failures\n`
  }

  report += `\n## Top Error Messages\n\n`
  const sortedErrors = Object.entries(byError).sort((a, b) => b[1] - a[1])
  for (const [error, count] of sortedErrors.slice(0, 15)) {
    report += `- \`${error}\`: ${count} occurrences\n`
  }

  report += `\n## Detailed Failures\n\n`
  for (const [category, categoryFailures] of sortedCategories) {
    report += `### ${category}\n\n`
    for (const failure of categoryFailures.slice(0, 50)) { // Limit to first 50 per category
      report += `#### \`${failure.file}\` > \`${failure.test}\`\n\n`
      report += `\`\`\`\n${failure.error}\n\`\`\`\n\n`
    }
    if (categoryFailures.length > 50) {
      report += `*... and ${categoryFailures.length - 50} more failures in this category*\n\n`
    }
  }

  return report
}

function main() {
  console.log('Running tests and generating failure report...\n')

  try {
    // Run tests - capture output even if tests fail
    let output: string
    try {
      output = execSync('npm test 2>&1', { encoding: 'utf-8', maxBuffer: 10 * 1024 * 1024 })
    } catch (error: any) {
      // Tests failed, but we still want the output
      output = error.stdout || error.message || ''
    }
    
    // Extract failures
    const failures = extractFailures(output)
    
    // Generate report
    const report = generateReport(failures)
    
    // Write to file
    const reportPath = join(process.cwd(), 'docs', 'TEST_FAILURES_DASHBOARD.md')
    writeFileSync(reportPath, report, 'utf-8')
    
    console.log(`✅ Report generated: ${reportPath}`)
    console.log(`\nTotal failures: ${failures.length}`)
    console.log(`\nBy category:`)
    const byCategory: Record<string, number> = {}
    for (const failure of failures) {
      byCategory[failure.category] = (byCategory[failure.category] || 0) + 1
    }
    for (const [cat, count] of Object.entries(byCategory).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${cat}: ${count}`)
    }
    
    process.exit(failures.length > 0 ? 1 : 0)
  } catch (error: any) {
    console.error('Error generating report:', error.message)
    process.exit(1)
  }
}

main()
