#!/usr/bin/env tsx

/**
 * PROTOCOL LINT V2 — Two-Tier Enforcement
 * 
 * STRICT MODE (default): Enforces OperationalState-only responses on EXTERNAL_PROTOCOL routes.
 * INTERNAL MODE: Reports violations on internal routes (auth/privacy checks) but doesn't block CI.
 */

import { readdir, readFile, stat, writeFile } from 'fs/promises'
import { join } from 'path'

let ts: typeof import('typescript')
try {
  ts = require('typescript')
  if (!ts) throw new Error('typescript not found')
} catch (e) {
  console.error('❌ Error: typescript package not found.')
  console.error('   Install with: npm install --save-dev typescript\n')
  process.exit(1)
}

type RouteClassification = 'EXTERNAL_PROTOCOL' | 'INTERNAL_UI' | 'EVIDENCE_INFRA' | 'INTERNAL_CONTROL'

interface Violation {
  file: string
  relativePath: string
  line: number
  column: number
  message: string
  code: string
  classification: RouteClassification
  severity: 'STRICT' | 'INTERNAL'
}

const FORBIDDEN_FIELDS = [
  'decision',
  'allowed',
  'denied',
  'risk_level',
  'fast_path_allowed',
  'permission',
  'approval',
  'authorization',
  'can_execute',
  'should_execute',
]

const REQUIRED_OPERATIONAL_STATE_FIELDS = [
  'subject',
  'state',
  'finality',
  'canonical',
  'assumed',
  'reliance',
  'authority_stage',
  'effective_at',
  'proof',
  'truth_source',
]

const strictViolations: Violation[] = []
const internalViolations: Violation[] = []
const syntheticStateWarnings: Array<{ relativePath: string; line: number }> = []

function inferRouteClassification(filePath: string): RouteClassification {
  if (
    filePath.includes('/api/verify/') ||
    filePath.includes('/api/audit/') ||
    filePath.includes('/api/enrollment/') ||
    filePath.includes('/api/origination/')
  ) {
    return 'EVIDENCE_INFRA'
  }
  if (filePath.includes('/api/org/') || filePath.includes('/api/internal/')) {
    return 'INTERNAL_UI'
  }
  if (filePath.includes('/api/sidecar/') || filePath.includes('/api/connectors/')) {
    return 'INTERNAL_CONTROL'
  }
  return 'EXTERNAL_PROTOCOL'
}

async function extractRouteClassification(
  filePath: string,
  content: string
): Promise<RouteClassification> {
  // Check for explicit ROUTE_CLASS declaration (supports "= 'X'" and ": RouteClassification = 'X'")
  const classMatch = content.match(/ROUTE_CLASS\s*(?::\s*\w+\s*)?=\s*['"](EXTERNAL_PROTOCOL|INTERNAL_UI|EVIDENCE_INFRA|INTERNAL_CONTROL|PUBLIC)['"]/)
  if (classMatch) {
    const declared = classMatch[1] as RouteClassification
    // Reject PUBLIC as invalid classification
    if (declared === 'PUBLIC') {
      strictViolations.push({
        file: filePath,
        relativePath: `${relativePath}/route.ts`,
        line: 1,
        column: 1,
        message: "PUBLIC is not a valid route classification. Use EVIDENCE_INFRA for public cacheable endpoints, or INTERNAL_UI for auth-required endpoints.",
        code: content.split('\n').slice(0, 5).join('\n'),
        classification: 'EXTERNAL_PROTOCOL',
        severity: 'STRICT',
      })
      return 'EXTERNAL_PROTOCOL' // Default to strictest for invalid classification
    }
    if (
      ['EXTERNAL_PROTOCOL', 'INTERNAL_UI', 'EVIDENCE_INFRA', 'INTERNAL_CONTROL'].includes(declared)
    ) {
      return declared
    }
  }
  return inferRouteClassification(filePath)
}

async function checkAuthProtection(content: string): Promise<boolean> {
  // Check for auth patterns
  const authPatterns = [
    /requireAuth/,
    /requireOrgMembership/,
    /getUser/,
    /auth\.getUser/,
    /Authorization.*Bearer/,
    /device.*token/i,
    /verifyDeviceToken/,
  ]
  return authPatterns.some((pattern) => pattern.test(content))
}

async function checkPrivacySafety(content: string): Promise<boolean> {
  // Check for secret leaks
  const dangerousPatterns = [
    /password.*['"]/i,
    /secret.*['"]/i,
    /token.*['"]/i,
    /api[_-]?key.*['"]/i,
    /\.env/,
  ]
  const hasDangerous = dangerousPatterns.some((pattern) => pattern.test(content))
  return !hasDangerous
}

async function scanDirectory(dir: string, relativePath: string): Promise<void> {
  try {
    const entries = await readdir(dir)
    for (const entry of entries) {
      const fullPath = join(dir, entry)
      const stats = await stat(fullPath)

      if (stats.isDirectory()) {
        await scanDirectory(fullPath, `${relativePath}/${entry}`)
      } else if (entry === 'route.ts' || entry === 'route.js') {
        const relPath = `${relativePath}/${entry}`.replace(/\/route\.(ts|js)$/, '')
        await analyzeRouteFile(fullPath, relPath)
      }
    }
  } catch (e) {
    // Directory doesn't exist - skip
  }
}

async function analyzeRouteFile(filePath: string, relativePath: string): Promise<void> {
  const content = await readFile(filePath, 'utf-8')

  // Hard stop: app/api/**/route.ts MUST export ROUTE_CLASS
  const hasRouteClass = /export\s+const\s+ROUTE_CLASS\s*[:=]/.test(content)
  if (relativePath.startsWith('app/api/') && !hasRouteClass) {
    strictViolations.push({
      file: filePath,
      relativePath: relativePath.includes('/route.') ? relativePath : `${relativePath}/route.ts`,
      line: 1,
      column: 1,
      message:
        "Missing ROUTE_CLASS export. Add: export const ROUTE_CLASS = 'EXTERNAL_PROTOCOL' | 'INTERNAL_UI' | 'EVIDENCE_INFRA' | 'INTERNAL_CONTROL' as const;",
      code: content.split('\n').slice(0, 5).join('\n'),
      classification: 'EXTERNAL_PROTOCOL',
      severity: 'STRICT',
    })
    return
  }

  const classification = await extractRouteClassification(filePath, content)
  const hasAuth = await checkAuthProtection(content)
  const isPrivacySafe = await checkPrivacySafety(content)

  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true)

  ts.forEachChild(sourceFile, (node) => {
    analyzeNode(node, sourceFile, filePath, relativePath, content, classification, hasAuth, isPrivacySafe)
  })
}

function analyzeNode(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  filePath: string,
  relativePath: string,
  content: string,
  classification: RouteClassification,
  hasAuth: boolean,
  isPrivacySafe: boolean
): void {
  if (ts.isReturnStatement(node)) {
    const expression = node.expression
    if (expression && ts.isCallExpression(expression)) {
      const callExpr = expression
      const expressionText = callExpr.expression.getText(sourceFile)

      // EXTERNAL_PROTOCOL: respond/respondError/respondArray/respondConflict/respondDegraded are compliant (return only OperationalState)
      if (
        classification === 'EXTERNAL_PROTOCOL' &&
        (expressionText.includes('respond(') ||
          expressionText.includes('respondError(') ||
          expressionText.includes('respondArray(') ||
          expressionText.includes('respondConflict(') ||
          expressionText.includes('respondDegraded('))
      ) {
        // Triage: synthetic state returned — verify this is correct (transient/not_found only)
        if (
          (expressionText.includes('respond(') || expressionText.includes('respondArray(')) &&
          (callExpr.arguments[0]?.getText(sourceFile).includes('buildSyntheticState(') ||
            callExpr.arguments[0]?.getText(sourceFile).includes('buildState('))
        ) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(callExpr.getStart())
          syntheticStateWarnings.push({ relativePath: `${relativePath}/route.ts`, line: line + 1 })
        }
        return // skip: protocol helper enforces OperationalState
      }

      if (
        expressionText.includes('NextResponse.json') ||
        expressionText.includes('Response.json') ||
        expressionText.includes('json(')
      ) {
        const args = callExpr.arguments
        if (args.length > 0) {
          const firstArg = args[0]
          analyzeResponseArgument(
            firstArg,
            sourceFile,
            filePath,
            relativePath,
            content,
            classification,
            hasAuth,
            isPrivacySafe
          )
        }
      }
    }
  }

  ts.forEachChild(node, (child) => {
    analyzeNode(child, sourceFile, filePath, relativePath, content, classification, hasAuth, isPrivacySafe)
  })
}

function analyzeResponseArgument(
  node: ts.Node,
  sourceFile: ts.SourceFile,
  filePath: string,
  relativePath: string,
  content: string,
  classification: RouteClassification,
  hasAuth: boolean,
  isPrivacySafe: boolean
): void {
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(node.getStart())
  const nodeText = node.getText(sourceFile)

  // Check forbidden fields
  for (const field of FORBIDDEN_FIELDS) {
    const regex = new RegExp(`['"]${field}['"]\\s*:`, 'g')
    if (regex.test(nodeText)) {
      const violation: Violation = {
        file: filePath,
        relativePath: `${relativePath}/route.ts`,
        line: line + 1,
        column: character + 1,
        message: `Forbidden field detected: "${field}". ExecutionOS protocol forbids decision/permission-style responses.`,
        code: extractCodeSnippet(content, line, 5),
        classification,
        severity: classification === 'EXTERNAL_PROTOCOL' ? 'STRICT' : 'INTERNAL',
      }
      if (violation.severity === 'STRICT') {
        strictViolations.push(violation)
      } else {
        internalViolations.push(violation)
      }
      return
    }
  }

  // Check OperationalState structure
  if (ts.isObjectLiteralExpression(node)) {
    const properties = node.properties
    const fieldNames = new Set<string>()

    for (const prop of properties) {
      if (ts.isPropertyAssignment(prop)) {
        const name = prop.name.getText(sourceFile)
        const cleanName = name.replace(/['"]/g, '')
        fieldNames.add(cleanName)
      } else if (ts.isShorthandPropertyAssignment(prop)) {
        const name = prop.name.getText(sourceFile)
        fieldNames.add(name)
      }
    }

    const hasRequiredFields = REQUIRED_OPERATIONAL_STATE_FIELDS.every((field) =>
      fieldNames.has(field)
    )
    const isErrorResponse = fieldNames.has('error') || fieldNames.has('message')

    if (!hasRequiredFields && fieldNames.size > 0 && !isErrorResponse) {
      // EXTERNAL_PROTOCOL must have OperationalState
      // Exception: /api/health is a simple health check endpoint, not EXTERNAL_PROTOCOL
      if (classification === 'EXTERNAL_PROTOCOL' && !relativePath.includes('/api/health')) {
        const missingFields = REQUIRED_OPERATIONAL_STATE_FIELDS.filter(
          (field) => !fieldNames.has(field)
        )
        const foundFields = Array.from(fieldNames)

        strictViolations.push({
          file: filePath,
          relativePath: `${relativePath}/route.ts`,
          line: line + 1,
          column: character + 1,
          message: `EXTERNAL_PROTOCOL route must return OperationalState. Missing: ${missingFields.join(', ')}. Found: ${foundFields.join(', ')}`,
          code: extractCodeSnippet(content, line, 10),
          classification,
          severity: 'STRICT',
        })
      } else if (classification === 'INTERNAL_UI' || classification === 'INTERNAL_CONTROL') {
        // Internal routes: check auth and privacy
        if (!hasAuth) {
          internalViolations.push({
            file: filePath,
            relativePath: `${relativePath}/route.ts`,
            line: line + 1,
            column: character + 1,
            message: `INTERNAL route missing auth protection. Add requireAuth() or device token verification.`,
            code: extractCodeSnippet(content, line, 5),
            classification,
            severity: 'INTERNAL',
          })
        }
        if (!isPrivacySafe) {
          internalViolations.push({
            file: filePath,
            relativePath: `${relativePath}/route.ts`,
            line: line + 1,
            column: character + 1,
            message: `INTERNAL route may leak secrets. Review for password/secret/token exposure.`,
            code: extractCodeSnippet(content, line, 5),
            classification,
            severity: 'INTERNAL',
          })
        }
      }
    }
  }
}

function extractCodeSnippet(content: string, lineNumber: number, contextLines: number): string {
  const lines = content.split('\n')
  const start = Math.max(0, lineNumber - contextLines)
  const end = Math.min(lines.length, lineNumber + contextLines + 1)

  const snippet = lines.slice(start, end)
  return snippet
    .map((line, idx) => {
      const actualLine = start + idx + 1
      const marker = actualLine === lineNumber + 1 ? '>>>' : '   '
      return `${marker} ${actualLine.toString().padStart(4)} | ${line}`
    })
    .join('\n')
}

async function main() {
  const mode = process.env.PROTOCOL_LINT_MODE || 'STRICT'
  const isStrict = mode === 'STRICT'

  console.log(`🔍 Protocol Lint V2 (${mode} mode)...\n`)

  // Scan app/api/**
  const apiDir = join(process.cwd(), 'app', 'api')
  await scanDirectory(apiDir, 'app/api')

  // Report results
  if (isStrict) {
    if (strictViolations.length > 0) {
      console.error('\n❌ STRICT VIOLATIONS DETECTED\n')
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')

      for (const violation of strictViolations) {
        console.error(`File: ${violation.relativePath}`)
        console.error(`Line: ${violation.line}, Column: ${violation.column}`)
        console.error(`Classification: ${violation.classification}`)
        console.error(`Message: ${violation.message}`)
        if (violation.code) {
          console.error(`Code:\n${violation.code}\n`)
        }
        console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n')
      }

      console.error(`\n❌ Found ${strictViolations.length} STRICT violation(s)`)
      console.error('EXTERNAL_PROTOCOL routes MUST return OperationalState only.\n')
      process.exit(1)
    } else {
      console.log('✅ All EXTERNAL_PROTOCOL routes comply')
      console.log(`   (${internalViolations.length} internal route issues found - run protocol:lint:internal to view)`)
      if (syntheticStateWarnings.length > 0) {
        const uniq = Array.from(
          new Map(syntheticStateWarnings.map((w) => [`${w.relativePath}:${w.line}`, w])).values()
        )
        console.log(`\n⚠️  Triage: ${uniq.length} route(s) return synthetic state — verify transient/not_found only.`)
        uniq.slice(0, 15).forEach((w) => console.log(`     ${w.relativePath}:${w.line}`))
        if (uniq.length > 15) console.log(`     ... and ${uniq.length - 15} more`)
      }
      console.log('')
    }
  } else {
    // INTERNAL mode: report but don't fail
    if (internalViolations.length > 0) {
      console.log(`\n⚠️  Found ${internalViolations.length} internal route issue(s)\n`)
      for (const violation of internalViolations.slice(0, 20)) {
        console.log(`  ${violation.relativePath}:${violation.line} - ${violation.message}`)
      }
      if (internalViolations.length > 20) {
        console.log(`  ... and ${internalViolations.length - 20} more`)
      }
    } else {
      console.log('✅ No internal route issues found\n')
    }
  }
}

main().catch((e) => {
  console.error('Fatal error:', e)
  process.exit(1)
})
