import { test, expect } from '@playwright/test'

/**
 * Smoke Tests for ExecuteOS Chat-First Experience
 * Phase 6: Beta Readiness
 * 
 * Minimum tests to verify core functionality works
 */

test.describe('ExecuteOS Smoke Tests', () => {
  test('landing page loads', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('body')).toBeVisible()
    // Check for ExecuteOS branding or key elements
    const heading = page.locator('h1, [role="heading"]').first()
    await expect(heading).toBeVisible()
  })

  test('demo page works', async ({ page }) => {
    await page.goto('/demo')
    await expect(page.locator('body')).toBeVisible()
    // Demo should be accessible without auth
    const demoContent = page.locator('text=/demo|try|example/i').first()
    await expect(demoContent).toBeVisible({ timeout: 5000 })
  })

  test('auth-gated /app redirects to login', async ({ page }) => {
    await page.goto('/app')
    // Should redirect to login
    await expect(page).toHaveURL(/\/auth\/login/, { timeout: 5000 })
  })

  test('chat renders when authenticated', async ({ page }) => {
    // This test requires authentication setup
    // For now, we'll skip if not authenticated
    test.skip(true, 'Requires auth setup - run manually after login')
    
    await page.goto('/app')
    // Wait for chat interface
    const chatInput = page.locator('textarea[placeholder*="handle"], textarea[placeholder*="want"]')
    await expect(chatInput).toBeVisible({ timeout: 10000 })
  })

  test('submit message triggers success response', async ({ page }) => {
    test.skip(true, 'Requires auth setup and API mocking - run manually')
    
    await page.goto('/app')
    const chatInput = page.locator('textarea[placeholder*="handle"]')
    await chatInput.fill('Test message')
    await chatInput.press('Enter')
    
    // Should show confirmation message
    const confirmation = page.locator('text=/got it|on it|handling/i')
    await expect(confirmation).toBeVisible({ timeout: 5000 })
  })

  test('drawer opens on approval request', async ({ page }) => {
    test.skip(true, 'Requires auth setup and approval trigger - run manually')
    
    await page.goto('/app')
    // Trigger approval (would need to create a goal that requires approval)
    // Check drawer opens
    const drawer = page.locator('[role="dialog"], [data-state="open"]')
    await expect(drawer).toBeVisible({ timeout: 10000 })
  })

  test('STOP ALL triggers pause', async ({ page }) => {
    test.skip(true, 'Requires auth setup and running goal - run manually')
    
    await page.goto('/app')
    const stopButton = page.locator('button:has-text("Stop All"), button:has-text("STOP")')
    await stopButton.click()
    
    // Should show confirmation message
    const confirmation = page.locator('text=/stopped|paused/i')
    await expect(confirmation).toBeVisible({ timeout: 5000 })
  })

  test('/healthz endpoint returns useful info', async ({ page }) => {
    const response = await page.request.get('/api/healthz')
    expect(response.status()).toBe(200)
    
    const data = await response.json()
    expect(data).toHaveProperty('status')
    expect(data).toHaveProperty('checks')
    expect(data.checks).toHaveProperty('database')
    expect(data.checks).toHaveProperty('env')
  })
})
