/**
 * E2E test server: starts Next.js on a random free port.
 * Prints the port to stdout for Playwright (e.g. "E2E_PORT=3001").
 * Keeps running until SIGINT/SIGTERM; used by npm run e2e.
 */

import { spawn, ChildProcess } from 'child_process'
import { createServer, type Server } from 'net'

function findFreePort(startPort: number = 3000, maxTries: number = 20): Promise<number> {
  return new Promise((resolve, reject) => {
    let port = startPort
    const tryNext = () => {
      if (port >= startPort + maxTries) {
        reject(new Error(`No free port in range ${startPort}-${startPort + maxTries - 1}`))
        return
      }
      const server: Server = createServer(() => {})
      server.listen(port, () => {
        server.close(() => resolve(port))
      })
      server.on('error', () => {
        port++
        tryNext()
      })
    }
    tryNext()
  })
}

async function waitForUrl(url: string, timeoutMs: number = 120000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url, { method: 'HEAD' })
      if (res.ok) return
    } catch {
      await new Promise((r) => setTimeout(r, 1000))
    }
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms`)
}

async function main() {
  const port = await findFreePort(3000, 30)
  const baseUrl = `http://localhost:${port}`

  const child: ChildProcess = spawn('npm', ['run', 'dev'], {
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: true,
    cwd: process.cwd(),
  })

  child.stdout?.on('data', (d) => process.stdout.write(d))
  child.stderr?.on('data', (d) => process.stderr.write(d))

  const exit = (code: number) => {
    child.kill('SIGTERM')
    process.exit(code)
  }

  child.on('error', (err) => {
    console.error('Test server error:', err)
    exit(1)
  })
  child.on('exit', (code) => {
    if (code != null && code !== 0) exit(code)
  })

  process.on('SIGINT', () => exit(0))
  process.on('SIGTERM', () => exit(0))

  try {
    await waitForUrl(baseUrl)
  } catch (e) {
    console.error('Server failed to become ready:', e)
    exit(1)
  }

  console.log(`E2E_PORT=${port}`)
  console.log(`TEST_BASE_URL=${baseUrl}`)
}

main()
