/**
 * Server-Only Import Boundary Tests
 * 
 * Statically scans for forbidden imports in client components:
 * - lib/supabase/server.ts
 * - Any server-only connectors
 * 
 * Fails fast if any leakage detected
 */

import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'

const FORBIDDEN_IMPORTS = [
  "from '@/lib/supabase/server'",
  "from '@/lib/supabase/server.ts'",
  "from '../supabase/server'",
  "from '../../supabase/server'",
  "import.*supabase/server",
]

const CLIENT_PATHS = [
  'components',
  'app/**/page.tsx',
  'app/**/layout.tsx',
]

function isClientFile(filePath: string): boolean {
  const content = readFileSync(filePath, 'utf-8')
  return content.includes("'use client'") || content.includes('"use client"')
}

function findForbiddenImports(filePath: string): string[] {
  const content = readFileSync(filePath, 'utf-8')
  const found: string[] = []

  FORBIDDEN_IMPORTS.forEach(pattern => {
    const regex = new RegExp(pattern.replace(/\*/g, '.*'), 'i')
    if (regex.test(content)) {
      found.push(pattern)
    }
  })

  return found
}

function getAllClientFiles(dir: string, baseDir: string = dir): string[] {
  const files: string[] = []
  
  try {
    const entries = readdirSync(dir)
    
    for (const entry of entries) {
      const fullPath = join(dir, entry)
      const stat = statSync(fullPath)
      
      if (stat.isDirectory()) {
        // Skip node_modules and .next
        if (entry === 'node_modules' || entry === '.next' || entry === '.git') {
          continue
        }
        files.push(...getAllClientFiles(fullPath, baseDir))
      } else if (entry.endsWith('.tsx') || entry.endsWith('.ts')) {
        if (isClientFile(fullPath)) {
          files.push(fullPath)
        }
      }
    }
  } catch (error) {
    // Directory might not exist or be accessible
  }
  
  return files
}

describe('Server-Only Import Boundaries', () => {
  it('should not import server-only modules in client components', () => {
    const projectRoot = process.cwd()
    const componentsDir = join(projectRoot, 'components')
    const appDir = join(projectRoot, 'app')
    
    const clientFiles: string[] = []
    
    // Scan components directory
    if (statSync(componentsDir).isDirectory()) {
      clientFiles.push(...getAllClientFiles(componentsDir))
    }
    
    // Scan app directory for client components
    if (statSync(appDir).isDirectory()) {
      clientFiles.push(...getAllClientFiles(appDir))
    }
    
    const violations: Array<{ file: string; imports: string[] }> = []
    
    clientFiles.forEach(file => {
      const forbidden = findForbiddenImports(file)
      if (forbidden.length > 0) {
        violations.push({
          file: file.replace(projectRoot, ''),
          imports: forbidden,
        })
      }
    })
    
    if (violations.length > 0) {
      const message = `Found ${violations.length} server-only import violations:\n${violations.map(v => `  - ${v.file}: ${v.imports.join(', ')}`).join('\n')}`
      throw new Error(message)
    }
    
    expect(violations.length).toBe(0)
  })
})
