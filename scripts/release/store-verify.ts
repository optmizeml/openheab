#!/usr/bin/env tsx
/**
 * Store Verify — Verify store pack hashes match
 * 
 * Reproducibility check: ensures packaged zips match expected hashes.
 */

import { readFileSync, existsSync, statSync } from 'fs'
import { join } from 'path'
import { createHash } from 'crypto'

const EXT_DIR = join(process.cwd(), 'packages/sidecar-extension')
const DIST_DIR = join(EXT_DIR, 'dist')
const PACK_FILE = join(DIST_DIR, 'store-pack.json')

interface StorePack {
  version: string
  timestamp: string
  packages: {
    chrome: { hash: string; size: number; path: string }
    edge: { hash: string; size: number; path: string }
    firefox: { hash: string; size: number; path: string }
  }
}

function computeHash(filePath: string): string {
  const content = readFileSync(filePath)
  return createHash('sha256').update(content).digest('hex')
}

function verifyPack(): boolean {
  console.log('🔍 Verifying store pack...\n')

  if (!existsSync(PACK_FILE)) {
    console.error(`❌ Pack file not found: ${PACK_FILE}`)
    console.error('Run: npm run release:store:pack')
    return false
  }

  const pack: StorePack = JSON.parse(readFileSync(PACK_FILE, 'utf-8'))
  console.log(`Version: ${pack.version}`)
  console.log(`Packaged: ${pack.timestamp}\n`)

  let allMatch = true

  for (const [browser, expected] of Object.entries(pack.packages)) {
    const zipPath = expected.path

    if (!existsSync(zipPath)) {
      console.error(`❌ ${browser}: Package not found: ${zipPath}`)
      allMatch = false
      continue
    }

    const actualHash = computeHash(zipPath)
    const actualSize = statSync(zipPath).size

    if (actualHash !== expected.hash) {
      console.error(`❌ ${browser}: Hash mismatch`)
      console.error(`   Expected: ${expected.hash}`)
      console.error(`   Actual:   ${actualHash}`)
      allMatch = false
    } else if (actualSize !== expected.size) {
      console.error(`❌ ${browser}: Size mismatch`)
      console.error(`   Expected: ${expected.size} bytes`)
      console.error(`   Actual:   ${actualSize} bytes`)
      allMatch = false
    } else {
      console.log(`✓ ${browser}: Hash and size match`)
    }
  }

  return allMatch
}

if (require.main === module) {
  const success = verifyPack()
  if (success) {
    console.log('\n✅ All packages verified')
    process.exit(0)
  } else {
    console.error('\n❌ Verification failed')
    process.exit(1)
  }
}

export { verifyPack }
