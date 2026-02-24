/**
 * E2E Test Setup
 * 
 * Verifies test environment is ready
 */

import { test, expect } from '@playwright/test'

test.describe('E2E Setup', () => {
  test('should load the app', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveTitle(/ExecuteOS|Digital Self/i)
  })

  test('should have chat interface', async ({ page }) => {
    await page.goto('/app')
    // Wait for page to load
    await page.waitForLoadState('networkidle')
    
    // Check for chat input or universal input
    const chatInput = page.locator('textarea, input[type="text"]').first()
    await expect(chatInput).toBeVisible({ timeout: 10000 })
  })
})
