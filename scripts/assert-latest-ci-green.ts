#!/usr/bin/env tsx
/**
 * Assert CI is green before deploy.
 * - In CI: no-op (we are in the pipeline).
 * - Local: if GITHUB_TOKEN (or ACTIONS_TOKEN) set, check latest run for repo via GitHub API; else require local `npm run test:ci` pass.
 * Safest path without token: run test:ci locally and fail if not green.
 */

const isCI = process.env.CI === 'true' || process.env.CI === '1'
const token = process.env.GITHUB_TOKEN || process.env.ACTIONS_TOKEN

async function checkGitHubActions(): Promise<boolean> {
  // Repo: infer from git remote or env
  const repo = process.env.GITHUB_REPOSITORY || process.env.REPO_SLUG
  if (!repo || !token) return false
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/actions/runs?per_page=5`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
    })
    if (!res.ok) return false
    const data = await res.json()
    const runs = data.workflow_runs || []
    const latest = runs.find((r: any) => r.event === 'push' && r.head_branch === 'main') || runs[0]
    if (!latest) return false
    const status = latest.conclusion || latest.status
    return status === 'success'
  } catch {
    return false
  }
}

async function main() {
  if (isCI) {
    console.log('[assert-latest-ci-green] In CI — skip (no-op)')
    process.exit(0)
  }

  if (token) {
    const green = await checkGitHubActions()
    if (green) {
      console.log('[assert-latest-ci-green] Latest CI run on main is green')
      process.exit(0)
    }
    console.warn('[assert-latest-ci-green] Could not confirm CI green (no repo or API failed). Requiring local test:ci.')
  }

  // No token or API failed: require local test:ci:core (Tier 1 - blocking)
  const { execSync } = await import('child_process')
  console.log('[assert-latest-ci-green] Running local test:ci:core (Tier 1 - blocking)...')
  try {
    execSync(`npm run test:ci:core`, {
      stdio: 'inherit',
      env: { ...process.env },
    })
    console.log('[assert-latest-ci-green] CI core passed')
    process.exit(0)
  } catch (e) {
    console.error('[assert-latest-ci-green] test:ci:core failed. Deploy refused.')
    process.exit(1)
  }
}

main()
