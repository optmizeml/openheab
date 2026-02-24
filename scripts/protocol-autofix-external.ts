#!/usr/bin/env tsx

/**
 * Protocol autofix — EXTERNAL_PROTOCOL routes only.
 * Converts safe patterns to OperationalState via respond().
 * Non-fixable routes written to docs/PROTOCOL_TODO_BACKLOG.md.
 */

import { readFile, writeFile, readdir, stat } from 'fs/promises'
import { join } from 'path'

const backlog: string[] = []
let fixed = 0
let skipped = 0

async function collectRouteFiles(dir: string, rel: string): Promise<string[]> {
  const out: string[] = []
  try {
    const entries = await readdir(dir)
    for (const entry of entries) {
      const full = join(dir, entry)
      const st = await stat(full)
      if (st.isDirectory()) out.push(...(await collectRouteFiles(full, `${rel}/${entry}`)))
      else if (entry === 'route.ts' || entry === 'route.js') out.push(join(dir, entry))
    }
  } catch (_) {}
  return out
}

async function processFile(filePath: string): Promise<'fixed' | 'skipped' | 'backlog'> {
  const content = await readFile(filePath, 'utf-8')

  if (!content.includes('ROUTE_CLASS')) return 'skipped'
  if (!content.includes("ROUTE_CLASS = 'EXTERNAL_PROTOCOL'")) return 'skipped'

  // Only auto-fix if we see a clear safe pattern and can map to state
  // Pattern 1: return NextResponse.json({ success: true, ... }) with no other decision fields
  const successOnlyMatch = content.match(
    /return\s+NextResponse\.json\s*\(\s*\{\s*success\s*:\s*true\s*[,}\s]/g
  )
  if (successOnlyMatch && successOnlyMatch.length === 1) {
    // Check if route has buildOperationalState or similar
    const hasStateBuilder =
      content.includes('buildOperationalState') ||
      content.includes('respond(') ||
      content.includes('respondConflict')
    if (hasStateBuilder) {
      // Already using state builder somewhere; don't overwrite
      return 'skipped'
    }
    // Cannot safely infer subject/state; add to backlog
    const rel = filePath.replace(process.cwd(), '').replace(/^[/\\]/, '')
    backlog.push(`- **${rel}**: Returns \`{ success: true }\`. Map to OperationalState (subject from route/params, state from domain). Refactor to use respond(buildOperationalState(...)) or respondConflict.`)
    return 'backlog'
  }

  // Pattern 2: decision/allowed/denied -> must use respondConflict or state
  if (
    /NextResponse\.json\s*\(\s*\{[^}]*\b(allowed|denied|decision|risk_level)\s*:/.test(content)
  ) {
    const rel = filePath.replace(process.cwd(), '').replace(/^[/\\]/, '')
    backlog.push(
      `- **${rel}**: Contains decision-style response. Replace with respondConflict() or OperationalState from state builder.`
    )
    return 'backlog'
  }

  return 'skipped'
}

async function main() {
  console.log('Protocol autofix (EXTERNAL_PROTOCOL only)\n')

  const apiDir = join(process.cwd(), 'app', 'api')
  const files = await collectRouteFiles(apiDir, 'app/api')

  for (const f of files) {
    const result = await processFile(f)
    if (result === 'fixed') fixed++
    else if (result === 'backlog') skipped++
  }

  const backlogContent = `# Protocol TODO Backlog (autofix run)

Generated: ${new Date().toISOString()}

Routes that could not be auto-fixed. Refactor to return OperationalState via respond() / respondArray() / respondConflict() / respondDegraded().

## EXTERNAL_PROTOCOL routes to fix

${backlog.join('\n')}

## Instructions

- Use \`buildOperationalState()\` when route reflects current authoritative state.
- Use \`respond()\` / \`respondArray()\` for success responses.
- Use \`respondConflict()\` for contradictions, \`respondDegraded()\` for system errors.
- Use \`respondError()\` only when OperationalState cannot be constructed.
`

  await writeFile('docs/PROTOCOL_TODO_BACKLOG.md', backlogContent)
  console.log(`Fixed: ${fixed}, Backlog: ${backlog.length}`)
  console.log('Wrote docs/PROTOCOL_TODO_BACKLOG.md')
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
