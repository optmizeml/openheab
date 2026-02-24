/**
 * INTEGRATION COLLAPSE CLI — Repository Scanner
 */

import { readdir, readFile, stat } from 'fs/promises'
import { join, extname } from 'path'

export interface ScanResult {
  cronJobs: Array<{
    file: string
    line: number
    pattern: string
    description: string
  }>
  pollingLoops: Array<{
    file: string
    line: number
    pattern: string
    description: string
  }>
  reconciliationCode: Array<{
    file: string
    line: number
    pattern: string
    description: string
  }>
  workflowEngines: Array<{
    file: string
    line: number
    pattern: string
    description: string
  }>
  retryLogic: Array<{
    file: string
    line: number
    pattern: string
    description: string
  }>
  estimatedLinesRemoved: number
  filesToDelete: string[]
}

const CODE_PATTERNS = {
  cronJobs: [
    { pattern: /setInterval\s*\(/gi, description: 'setInterval polling' },
    { pattern: /cron\.schedule\s*\(/gi, description: 'cron.schedule' },
    { pattern: /node-cron/gi, description: 'node-cron usage' },
    { pattern: /@schedule/gi, description: 'NestJS @Schedule decorator' },
  ],
  pollingLoops: [
    { pattern: /while\s*\(.*\)\s*\{[\s\S]*?await\s+.*sleep/gi, description: 'while loop with sleep' },
    { pattern: /pollForUpdates\s*\(/gi, description: 'pollForUpdates function' },
    { pattern: /checkStatus\s*\(/gi, description: 'checkStatus function' },
    { pattern: /refreshState\s*\(/gi, description: 'refreshState function' },
  ],
  reconciliationCode: [
    { pattern: /reconcile\w*\s*\(/gi, description: 'reconcile function' },
    { pattern: /syncWithExternal\s*\(/gi, description: 'syncWithExternal function' },
    { pattern: /resolveConflicts\s*\(/gi, description: 'resolveConflicts function' },
    { pattern: /eventual.*consistency/gi, description: 'eventual consistency handler' },
  ],
  workflowEngines: [
    { pattern: /workflow.*engine/gi, description: 'workflow engine' },
    { pattern: /processWorkflow\s*\(/gi, description: 'processWorkflow function' },
    { pattern: /executeWorkflow\s*\(/gi, description: 'executeWorkflow function' },
    { pattern: /workflow.*state.*machine/gi, description: 'state machine workflow' },
  ],
  retryLogic: [
    { pattern: /retryOperation\s*\(/gi, description: 'retryOperation function' },
    { pattern: /exponentialBackoff\s*\(/gi, description: 'exponentialBackoff function' },
    { pattern: /maxRetries/gi, description: 'maxRetries pattern' },
    { pattern: /\.retry\s*\(/gi, description: '.retry() method' },
  ],
}

const IGNORE_PATTERNS = [
  /node_modules/,
  /\.git/,
  /dist/,
  /build/,
  /\.next/,
  /coverage/,
]

const CODE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.py', '.go', '.java', '.rb']

export async function scanRepository(repoPath: string): Promise<ScanResult> {
  const result: ScanResult = {
    cronJobs: [],
    pollingLoops: [],
    reconciliationCode: [],
    workflowEngines: [],
    retryLogic: [],
    estimatedLinesRemoved: 0,
    filesToDelete: [],
  }

  await scanDirectory(repoPath, repoPath, result)
  
  // Estimate lines removed (rough: 50 lines per pattern match)
  result.estimatedLinesRemoved =
    result.cronJobs.length * 50 +
    result.pollingLoops.length * 80 +
    result.reconciliationCode.length * 150 +
    result.workflowEngines.length * 200 +
    result.retryLogic.length * 100

  // Identify files that can be deleted (files with only deletable patterns)
  const filePatternCounts = new Map<string, number>()
  for (const category of Object.keys(CODE_PATTERNS) as Array<keyof typeof CODE_PATTERNS>) {
    for (const match of result[category]) {
      filePatternCounts.set(match.file, (filePatternCounts.get(match.file) || 0) + 1)
    }
  }

  // Files with 3+ matches are likely deletable
  for (const [file, count] of filePatternCounts.entries()) {
    if (count >= 3) {
      result.filesToDelete.push(file)
    }
  }

  return result
}

async function scanDirectory(
  rootPath: string,
  currentPath: string,
  result: ScanResult
): Promise<void> {
  const entries = await readdir(currentPath)

  for (const entry of entries) {
    const fullPath = join(currentPath, entry)
    const relativePath = fullPath.replace(rootPath + '/', '')

    // Skip ignored patterns
    if (IGNORE_PATTERNS.some((pattern) => pattern.test(relativePath))) {
      continue
    }

    const stats = await stat(fullPath)

    if (stats.isDirectory()) {
      await scanDirectory(rootPath, fullPath, result)
    } else if (stats.isFile() && CODE_EXTENSIONS.includes(extname(entry))) {
      await scanFile(fullPath, relativePath, result)
    }
  }
}

async function scanFile(
  filePath: string,
  relativePath: string,
  result: ScanResult
): Promise<void> {
  const content = await readFile(filePath, 'utf-8')
  const lines = content.split('\n')

  // Scan each category
  for (const [category, patterns] of Object.entries(CODE_PATTERNS) as Array<
    [keyof typeof CODE_PATTERNS, Array<{ pattern: RegExp; description: string }>]
  >) {
    for (const { pattern, description } of patterns) {
      const matches = [...content.matchAll(pattern)]
      for (const match of matches) {
        if (match.index !== undefined) {
          const lineNumber =
            content.substring(0, match.index).split('\n').length
          result[category].push({
            file: relativePath,
            line: lineNumber,
            pattern: match[0].substring(0, 50),
            description,
          })
        }
      }
    }
  }
}
