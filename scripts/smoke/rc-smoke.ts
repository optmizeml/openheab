/**
 * RC v1.9 — Production Smoke Checks
 * 
 * Automated, deterministic smoke checks for release candidate.
 * Can be run in CI or manually before release.
 */

import { createClient } from '@/lib/supabase/server'

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'http://localhost:3000'

interface SmokeCheck {
  name: string
  endpoint: string
  method?: 'GET' | 'POST'
  validate: (data: any) => { pass: boolean; error?: string }
  requiresAuth?: boolean
}

const checks: SmokeCheck[] = [
  {
    name: 'Health endpoint',
    endpoint: '/api/health',
    validate: (data) => {
      if (!data || typeof data !== 'object') {
        return { pass: false, error: 'Invalid response format' }
      }
      return { pass: true }
    },
  },
  {
    name: 'System status',
    endpoint: '/api/system/status',
    validate: (data) => {
      if (!data || typeof data !== 'object') {
        return { pass: false, error: 'Invalid response format' }
      }
      // Should have basic keys
      const requiredKeys = ['status', 'timestamp']
      for (const key of requiredKeys) {
        if (!(key in data)) {
          return { pass: false, error: `Missing key: ${key}` }
        }
      }
      return { pass: true }
    },
  },
]

async function runSmokeCheck(check: SmokeCheck): Promise<{ pass: boolean; error?: string }> {
  try {
    const url = `${BASE_URL}${check.endpoint}`
    const options: RequestInit = {
      method: check.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    }

    // Add auth if required (for internal endpoints, use service role)
    if (check.requiresAuth) {
      // Note: In production, this would use proper auth
      // For smoke checks, we may need to skip auth-required endpoints or use test tokens
    }

    const response = await fetch(url, options)
    if (!response.ok) {
      return { pass: false, error: `HTTP ${response.status}: ${response.statusText}` }
    }

    const data = await response.json()
    return check.validate(data)
  } catch (error: unknown) {
    return {
      pass: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

async function main() {
  console.log('🔍 Running RC v1.9 smoke checks...\n')

  let passed = 0
  let failed = 0
  const failures: Array<{ name: string; error: string }> = []

  for (const check of checks) {
    process.stdout.write(`  ${check.name}... `)
    const result = await runSmokeCheck(check)

    if (result.pass) {
      console.log('✅')
      passed++
    } else {
      console.log(`❌ ${result.error || 'Failed'}`)
      failed++
      failures.push({ name: check.name, error: result.error || 'Unknown error' })
    }
  }

  console.log(`\n📊 Results: ${passed} passed, ${failed} failed`)

  if (failed > 0) {
    console.log('\n❌ Failures:')
    failures.forEach((f) => {
      console.log(`  - ${f.name}: ${f.error}`)
    })
    process.exit(1)
  }

  console.log('\n✅ All smoke checks passed!')
  process.exit(0)
}

main().catch((error) => {
  console.error('💥 Smoke check script failed:', error)
  process.exit(1)
})
