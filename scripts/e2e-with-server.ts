/**
 * Run E2E tests with a dynamically started Next.js server (no hard-coded port).
 * Starts test-server, reads E2E_PORT, runs Playwright with TEST_BASE_URL, then stops the server.
 */

import { spawn, type ChildProcess } from 'child_process'
import { execSync } from 'child_process'
import { createInterface } from 'readline'

async function main() {
  const serverProcess: ChildProcess = spawn('npx', ['tsx', 'scripts/test-server.ts'], {
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
    cwd: process.cwd(),
  })

  let port: number | null = null
  const rl = createInterface({ input: serverProcess.stdout!, crlfDelay: Infinity })
  for await (const line of rl) {
    const m = line.match(/E2E_PORT=(\d+)/)
    if (m) {
      port = parseInt(m[1], 10)
      break
    }
  }
  rl.close()

  if (port == null) {
    console.error('Could not read E2E_PORT from test-server')
    serverProcess.kill('SIGTERM')
    process.exit(1)
  }

  const baseUrl = `http://localhost:${port}`

  try {
    execSync('npx playwright test', {
      encoding: 'utf-8',
      stdio: 'inherit',
      env: { ...process.env, TEST_BASE_URL: baseUrl },
      cwd: process.cwd(),
    })
  } finally {
    serverProcess.kill('SIGTERM')
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
