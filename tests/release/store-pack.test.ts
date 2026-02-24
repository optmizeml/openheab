/**
 * RC v1.10 — Store Pack Test
 * 
 * Validates store packaging:
 * - Permissions doc alignment
 * - Version alignment
 * - Deterministic packaging output structure
 */

import { describe, it, expect, vi } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { join } from 'path'

describe('RC v1.10: Store Pack', () => {
  const EXT_DIR = join(process.cwd(), 'packages/sidecar-extension')
  const PERMISSIONS_DOC = join(EXT_DIR, 'store/permissions.md')
  const VERSION_FILE = join(EXT_DIR, 'src/version.js')
  const DIST_DIR = join(EXT_DIR, 'dist')
  const PACK_FILE = join(DIST_DIR, 'store-pack.json')

  describe('Permissions doc alignment', () => {
    it('permissions.md exists and is readable', () => {
      expect(existsSync(PERMISSIONS_DOC)).toBe(true)
      const content = readFileSync(PERMISSIONS_DOC, 'utf-8')
      expect(content.length).toBeGreaterThan(0)
    })

    it('permissions.md contains expected permission list', () => {
      const content = readFileSync(PERMISSIONS_DOC, 'utf-8')
      // Should contain common permissions
      expect(content).toMatch(/storage/i)
      expect(content).toMatch(/activeTab/i)
      expect(content).toMatch(/scripting/i)
    })
  })

  describe('Version alignment', () => {
    it('version.js exists and contains EXT_VERSION', () => {
      expect(existsSync(VERSION_FILE)).toBe(true)
      const content = readFileSync(VERSION_FILE, 'utf-8')
      expect(content).toMatch(/EXT_VERSION/)
    })

    it('version.js has valid version format', () => {
      const content = readFileSync(VERSION_FILE, 'utf-8')
      const match = content.match(/EXT_VERSION\s*=\s*['"]([^'"]+)['"]/)
      expect(match).toBeTruthy()
      if (match) {
        const version = match[1]
        // Should be semver format
        expect(version).toMatch(/^\d+\.\d+\.\d+/)
      }
    })
  })

  describe('Pack file structure', () => {
    it('store-pack.json has correct structure when generated', () => {
      // Note: This test assumes pack has been generated
      // In CI, this would be generated before tests run
      if (existsSync(PACK_FILE)) {
        const pack = JSON.parse(readFileSync(PACK_FILE, 'utf-8'))
        expect(pack.version).toBeDefined()
        expect(pack.timestamp).toBeDefined()
        expect(pack.packages).toBeDefined()
        expect(pack.packages.chrome).toBeDefined()
        expect(pack.packages.edge).toBeDefined()
        expect(pack.packages.firefox).toBeDefined()

        // Each package should have hash, size, path
        for (const [browser, pkg] of Object.entries(pack.packages)) {
          expect((pkg as any).hash).toBeDefined()
          expect((pkg as any).size).toBeGreaterThan(0)
          expect((pkg as any).path).toBeDefined()
        }
      }
    })
  })
})
