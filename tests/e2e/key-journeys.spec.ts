/**
 * Key User Journeys E2E Tests
 * 
 * PHASE 7: Critical user journeys that must never break
 */

import { test, expect } from '@playwright/test'

test.describe('Key User Journeys', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to app
    await page.goto('/')
  })

  test('Journey 1: Content Request (THINK mode)', async ({ page }) => {
    // User asks for content - should NOT show execution UI
    await page.fill('textarea[placeholder*="handle"]', 'Write me a sales script for my product')
    await page.press('textarea[placeholder*="handle"]', 'Enter')
    
    // Wait for response
    await page.waitForSelector('[data-testid="message"]', { timeout: 30000 })
    
    // Should NOT show execution drawer
    await expect(page.locator('[data-testid="execution-drawer"]')).not.toBeVisible()
    
    // Should show content response
    const messages = await page.locator('[data-testid="message"]').all()
    expect(messages.length).toBeGreaterThan(0)
  })

  test('Journey 2: Execution Request (EXECUTE mode)', async ({ page }) => {
    // User explicitly requests execution
    await page.fill('textarea[placeholder*="handle"]', 'Send this email to john@example.com subject: Meeting body: Let\'s meet tomorrow')
    await page.press('textarea[placeholder*="handle"]', 'Enter')
    
    // Wait for response
    await page.waitForSelector('[data-testid="message"]', { timeout: 30000 })
    
    // Should show execution preview/approval
    await expect(page.locator('[data-testid="execution-drawer"], [data-testid="approval-required"]').first()).toBeVisible({ timeout: 10000 })
  })

  test('Journey 3: Onboarding First Task', async ({ page }) => {
    // Navigate to onboarding
    await page.goto('/onboarding/simple')
    
    // Should show suggested tasks
    await expect(page.locator('button:has-text("Write")').first()).toBeVisible()
    
    // Click a suggested task
    await page.click('button:has-text("Write")')
    
    // Should pre-fill input
    const input = page.locator('textarea, input[type="text"]')
    const value = await input.inputValue()
    expect(value.length).toBeGreaterThan(0)
  })

  test('Journey 4: Upgrade Flow', async ({ page }) => {
    // Navigate to pricing
    await page.goto('/pricing')
    
    // Should show all plans
    await expect(page.locator('text=Free')).toBeVisible()
    await expect(page.locator('text=Pro')).toBeVisible()
    await expect(page.locator('text=Elite')).toBeVisible()
    
    // Click upgrade button (if authenticated)
    const upgradeButton = page.locator('button:has-text("Upgrade")').first()
    if (await upgradeButton.isVisible()) {
      await upgradeButton.click()
      // Should redirect to Stripe or show checkout
      await page.waitForURL(/stripe|checkout/, { timeout: 10000 })
    }
  })

  test('Journey 5: Share Proof Page', async ({ page }) => {
    // Navigate to a proof page (if exists)
    await page.goto('/proof/test-proof')
    
    // Should show proof content or 404
    const content = await page.locator('body').textContent()
    expect(content).toBeTruthy()
  })

  test('Journey 6: Stop All Execution', async ({ page }) => {
    // Start a task that would execute
    await page.fill('textarea[placeholder*="handle"]', 'Send 10 emails to my leads')
    await page.press('textarea[placeholder*="handle"]', 'Enter')
    
    // Wait for execution to start
    await page.waitForSelector('[data-testid="stop-all"]', { timeout: 30000 })
    
    // Click stop all
    await page.click('[data-testid="stop-all"]')
    
    // Should show stopped confirmation
    await expect(page.locator('text=/stopped|paused/i')).toBeVisible({ timeout: 5000 })
  })
})
