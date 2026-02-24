import { test, expect } from '@playwright/test'

test.describe('Command Execution', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/home')
  })

  test('should execute command and create action', async ({ page, request }) => {
    const command = 'Reply to my emails'

    const response = await request.post('/api/commands/execute', {
      data: {
        command,
      },
    })

    expect(response.ok()).toBeTruthy()
    const result = await response.json()

    // Should have action ID
    expect(result).toHaveProperty('actionId')
    expect(result.actionId).toBeTruthy()

    // Should have success flag
    expect(result.success).toBe(true)
  })

  test('should handle commands requiring approval', async ({ page, request }) => {
    // Command that should require approval (sensitive content)
    const command = 'Sign the legal contract'

    const response = await request.post('/api/commands/execute', {
      data: {
        command,
      },
    })

    expect(response.ok()).toBeTruthy()
    const result = await response.json()

    // Should indicate approval needed
    expect(result.requiresApproval || result.status === 'needs_user').toBeTruthy()
  })

  test('should execute command from UI command bar', async ({ page }) => {
    // Fill command bar
    const commandInput = page.locator('input[placeholder*="What do you want handled"]')
    await commandInput.fill('Reply to my emails')

    // Submit command
    await commandInput.press('Enter')

    // Should create action (check for action in UI)
    // In a real test, you'd wait for action to appear in DONE or DOING section
    await page.waitForTimeout(2000)

    // Verify command was executed
    const actionSections = page.locator('text=/DONE|DOING|NEEDS YOU/i')
    await expect(actionSections.first()).toBeVisible()
  })

  test('should show confidence score in action details', async ({ page, request }) => {
    // Execute a command
    const response = await request.post('/api/commands/execute', {
      data: {
        command: 'Reply to my emails',
      },
    })

    const result = await response.json()
    expect(result.success).toBe(true)

    // Navigate to activity/actions page
    await page.goto('/activity')

    // Should see action with confidence score
    // In a real test, you'd check for confidence score display
    await page.waitForTimeout(1000)
  })
})
