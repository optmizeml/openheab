/**
 * V14 — Assist route modules do not call cookies() at module scope
 */

import { readFileSync } from 'fs'
import { join } from 'path'

const ASSIST_ROUTES = [
  'app/api/assist/pair/route.ts',
  'app/api/assist/heartbeat/route.ts',
  'app/api/assist/context/route.ts',
  'app/api/assist/action/route.ts',
  'app/api/assist/status/route.ts',
]

describe('Assist routes no cookies at import', () => {
  ASSIST_ROUTES.forEach((rel) => {
    it(`${rel} does not use cookies() at module scope`, () => {
      const content = readFileSync(join(process.cwd(), rel), 'utf8')
      const lines = content.split('\n')
      const hasModuleScopeCookies = lines.some((line, i) => {
        if (!line.includes('cookies()')) return false
        const trimmed = line.trim()
        if (trimmed.startsWith('//') || trimmed.startsWith('*')) return false
        return true
      })
      expect(hasModuleScopeCookies).toBe(false)
    })
  })
})
