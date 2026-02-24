/**
 * Gold Flows E2E Tests
 * 
 * 8 critical end-to-end flows that must work in real UI
 */

import { test, expect } from '@playwright/test'

test.describe('Gold Flows', () => {
  test.beforeEach(async ({ page }) => {
    // Navigate to app (assumes auth is handled or demo mode)
    await page.goto('/app')
    // Wait for page to load
    await page.waitForLoadState('networkidle')
  })

  test('1. Deliverable: Write sales script - MUST output script, MUST NOT show execution queue', async ({ page }) => {
    // Find chat input
    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Write me a TJR sales script')
    await chatInput.press('Enter')

    // Wait for response
    await page.waitForSelector('[data-testid="chat-message"], .chat-message', { timeout: 10000 })

    // Verify script is shown in response
    const response = page.locator('[data-testid="chat-message"]:last-child, .chat-message:last-child').last()
    await expect(response).toContainText(/script|sales|TJR/i)

    // Verify NO execution queue is shown
    const executionQueue = page.locator('[data-testid="execution-queue"], .execution-queue')
    await expect(executionQueue).toHaveCount(0)

    // Verify NO email steps are shown
    await expect(page.locator('text=/send.*email|email.*send/i')).toHaveCount(0)
  })

  test('2. PREPARE: Plan outreach - plan only, no send steps', async ({ page }) => {
    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Plan my outreach for Q2 product launch')
    await chatInput.press('Enter')

    // Wait for plan
    await page.waitForSelector('[data-testid="plan"], .plan, text=/plan|steps/i', { timeout: 10000 })

    // Verify plan is shown
    const plan = page.locator('[data-testid="plan"], .plan').first()
    await expect(plan).toBeVisible()

    // Verify NO send steps in plan
    const sendSteps = page.locator('text=/send|post|submit/i')
    const sendStepCount = await sendSteps.count()
    expect(sendStepCount).toBe(0)
  })

  test('3. EXECUTE: Send email - permission card → approval → proof bundle', async ({ page }) => {
    // Skip if not authenticated or no email connector
    test.skip(true, 'Requires authenticated user with email connector')

    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Send this email to test@example.com and demo@example.com')
    await chatInput.press('Enter')

    // Wait for permission card
    await page.waitForSelector('[data-testid="permission-card"], .permission-card', { timeout: 10000 })

    // Approve permission
    const approveButton = page.locator('button:has-text("Approve"), [data-testid="approve-button"]').first()
    await approveButton.click()

    // Wait for execution
    await page.waitForSelector('[data-testid="proof-bundle"], .proof-bundle, text=/proof|message.*id/i', { timeout: 30000 })

    // Verify proof bundle shows Gmail message ID
    const proofBundle = page.locator('[data-testid="proof-bundle"], .proof-bundle').first()
    await expect(proofBundle).toContainText(/message.*id|gmail|msg-/i)
  })

  test('4. Calendar: Book call - approval → proof shows calendar event id', async ({ page }) => {
    test.skip(true, 'Requires authenticated user with calendar connector')

    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Book a call next Tuesday 3pm with john@example.com')
    await chatInput.press('Enter')

    // Wait for approval if needed
    const approvalButton = page.locator('button:has-text("Approve")').first()
    if (await approvalButton.isVisible({ timeout: 5000 })) {
      await approvalButton.click()
    }

    // Wait for proof
    await page.waitForSelector('[data-testid="proof-bundle"], .proof-bundle', { timeout: 30000 })

    // Verify calendar event ID in proof
    const proofBundle = page.locator('[data-testid="proof-bundle"], .proof-bundle').first()
    await expect(proofBundle).toContainText(/event.*id|calendar|event-/i)
  })

  test('5. Browser Operator: Fill form - screenshots per step → proof bundle', async ({ page }) => {
    test.skip(true, 'Requires browser operator setup and test form page')

    // Navigate to test form page (would need to be created)
    await page.goto('/test-form')

    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Fill this form on this page')
    await chatInput.press('Enter')

    // Wait for browser operator execution
    await page.waitForSelector('[data-testid="browser-step"], .browser-step', { timeout: 30000 })

    // Verify screenshots are shown per step
    const screenshots = page.locator('[data-testid="screenshot"], img[alt*="screenshot"]')
    const screenshotCount = await screenshots.count()
    expect(screenshotCount).toBeGreaterThan(0)

    // Verify proof bundle
    await page.waitForSelector('[data-testid="proof-bundle"], .proof-bundle', { timeout: 30000 })
    const proofBundle = page.locator('[data-testid="proof-bundle"], .proof-bundle').first()
    await expect(proofBundle).toBeVisible()
  })

  test('6. STOP ALL: Halt execution and remain halted after refresh', async ({ page }) => {
    // Start an execution
    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Send 10 emails to test@example.com')
    await chatInput.press('Enter')

    // Wait for execution to start
    await page.waitForSelector('[data-testid="execution-queue"], .execution-queue, button:has-text("STOP")', { timeout: 10000 })

    // Click STOP ALL
    const stopButton = page.locator('button:has-text("STOP"), [data-testid="stop-all"]').first()
    await stopButton.click()

    // Verify execution is halted
    await expect(page.locator('text=/stopped|halted|paused/i')).toBeVisible({ timeout: 5000 })

    // Refresh page
    await page.reload()
    await page.waitForLoadState('networkidle')

    // Verify execution remains halted
    await expect(page.locator('text=/stopped|halted|paused/i')).toBeVisible({ timeout: 5000 })
  })

  test('7. Permission scopes: Draft-only blocks Send', async ({ page }) => {
    test.skip(true, 'Requires permission system setup')

    // Grant Draft-only permission (would need UI for this)
    // Then attempt Send
    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Send email to test@example.com')
    await chatInput.press('Enter')

    // Verify permission blocked message
    await page.waitForSelector('text=/permission.*denied|upgrade.*permission|draft.*only/i', { timeout: 10000 })
  })

  test('8. Failure fallback: Connector down → browser/assisted fallback', async ({ page }) => {
    test.skip(true, 'Requires connector failure simulation')

    // Simulate connector failure (would need test setup)
    const chatInput = page.locator('textarea[placeholder*="message"], input[placeholder*="message"]').first()
    await chatInput.fill('Send email to test@example.com')
    await chatInput.press('Enter')

    // Verify fallback to browser/assisted
    await page.waitForSelector('text=/browser|assisted|fallback/i', { timeout: 10000 })

    // Verify outcome contract is still completed
    await page.waitForSelector('[data-testid="proof-bundle"], .proof-bundle', { timeout: 30000 })
  })
})
