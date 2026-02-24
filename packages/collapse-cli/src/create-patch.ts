/**
 * INTEGRATION COLLAPSE CLI — Patch Creator
 */

import { exec } from 'child_process'
import { promisify } from 'util'
import { writeFile } from 'fs/promises'
import { scanRepository } from './scan'
import { generateAdapter } from './generate-adapter'
import { join } from 'path'

const execAsync = promisify(exec)

export async function createPatch(
  repoPath: string,
  outputFile: string,
  dryRun: boolean = false
): Promise<void> {
  console.log(`[Patch] Scanning repository: ${repoPath}`)
  const scanResult = await scanRepository(repoPath)

  console.log(`[Patch] Found ${scanResult.filesToDelete.length} files to delete`)
  console.log(`[Patch] Estimated ${scanResult.estimatedLinesRemoved} lines to remove`)

  if (dryRun) {
    console.log('[Patch] Dry run - no patch created')
    return
  }

  // Generate adapter skeleton
  const adapterDir = join(repoPath, 'executionos-adapter')
  await generateAdapter('custom', adapterDir)

  // Create patch content
  const patchContent = generatePatchContent(scanResult, adapterDir)

  await writeFile(outputFile, patchContent, 'utf-8')
  console.log(`[Patch] Created patch: ${outputFile}`)
}

function generatePatchContent(
  scanResult: Awaited<ReturnType<typeof scanRepository>>,
  adapterDir: string
): string {
  const lines: string[] = []

  // Header
  lines.push('From: ExecutionOS Integration Collapse')
  lines.push('Date: ' + new Date().toISOString())
  lines.push('Subject: Integration Collapse - Delete workflow engines, add mirror worker')
  lines.push('')
  lines.push('---')

  // Add mirror worker deployment files
  lines.push('--- a/executionos-mirror-worker/Dockerfile')
  lines.push('+++ b/executionos-mirror-worker/Dockerfile')
  lines.push('@@ -0,0 +1,10 @@')
  lines.push('+FROM node:20-alpine')
  lines.push('+WORKDIR /app')
  lines.push('+COPY package*.json ./')
  lines.push('+RUN npm ci --only=production')
  lines.push('+COPY . ./')
  lines.push('+RUN npm run build')
  lines.push('+EXPOSE 3000')
  lines.push('+CMD ["npm", "start"]')

  // Add adapter
  lines.push('')
  lines.push('--- a/executionos-adapter/adapter.ts')
  lines.push('+++ b/executionos-adapter/adapter.ts')
  lines.push('@@ -0,0 +1,50 @@')
  lines.push('+// Generated adapter - implement TODO items')

  // Delete files
  for (const file of scanResult.filesToDelete.slice(0, 10)) {
    // Only delete files with safe patterns (not core app logic)
    if (
      file.includes('workflow') ||
      file.includes('poll') ||
      file.includes('reconcile') ||
      file.includes('retry')
    ) {
      lines.push('')
      lines.push(`--- a/${file}`)
      lines.push(`+++ /dev/null`)
      lines.push(`@@ -1,${estimateFileLines(file)} +0,0 @@`)
      lines.push(`-// File deleted by ExecutionOS Integration Collapse`)
    }
  }

  return lines.join('\n')
}

function estimateFileLines(filePath: string): number {
  // Rough estimate: 100 lines per file
  return 100
}
