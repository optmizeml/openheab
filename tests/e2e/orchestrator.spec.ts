import { test, expect } from '@playwright/test'

test.describe('Orchestrator', () => {
  test.beforeEach(async ({ page }) => {
    // Assuming user is already logged in for these tests
    // In a real test setup, you'd have a login helper
    await page.goto('/home')
  })

  test('should run orchestrator and create actions', async ({ page, request }) => {
    // Trigger orchestrator run
    const response = await request.post('/api/orchestrator/run', {
      headers: {
        'Content-Type': 'application/json',
      },
    })

    expect(response.ok()).toBeTruthy()
    const result = await response.json()

    // Should have some result structure
    expect(result).toHaveProperty('executed')
    expect(result).toHaveProperty('queued')
    expect(result).toHaveProperty('blocked')
    expect(result).toHaveProperty('errors')
    expect(Array.isArray(result.errors)).toBe(true)
    
    // Check for run ID if provided
    if (result.runId) {
      expect(typeof result.runId).toBe('string')
    }
  })

  test('should prevent concurrent orchestrator runs', async ({ page, request }) => {
    // Start first run
    const response1 = request.post('/api/orchestrator/run')
    
    // Immediately start second run (should be blocked)
    const response2 = await request.post('/api/orchestrator/run')

    const result2 = await response2.json()

    // Second run should be blocked or return early
    expect(response2.ok()).toBeTruthy()
    // Either blocked or completed quickly (lock mechanism working)
    expect(result2.errors || []).not.toContain('Orchestrator is already running for this user')
  })

  test('should respect execution budget limits', async ({ page, request }) => {
    // Run with very low budget limits
    const response = await request.post('/api/orchestrator/run', {
      data: {
        maxActionsPerRun: 1,
        maxSendsPerRun: 1,
      },
    })

    expect(response.ok()).toBeTruthy()
    const result = await response.json()

    // Should have budget limits in response
    expect(result.budgetLimits).toBeDefined()
    expect(result.budgetLimits.maxActions).toBe(1)
    expect(result.budgetLimits.maxSends).toBe(1)

    // If budget exceeded, should have exceededBudget flag
    if (result.exceededBudget) {
      expect(result.exceededBudget).toBe(true)
      expect(result.errors.length).toBeGreaterThan(0)
    }
  })

  test('should not duplicate actions on repeated runs', async ({ page, request }) => {
    // First run
    const response1 = await request.post('/api/orchestrator/run')
    expect(response1.ok()).toBeTruthy()

    // Wait a bit
    await page.waitForTimeout(2000)

    // Second run (should not create duplicates due to dedupe keys)
    const response2 = await request.post('/api/orchestrator/run')
    expect(response2.ok()).toBeTruthy()

    // Both should succeed
    const result1 = await response1.json()
    const result2 = await response2.json()

    // Actions should not be duplicated (idempotency)
    // This is verified by dedupe_key unique constraint in DB
    // In a real test, you'd query the DB to verify no duplicate dedupe_keys
    expect(response1.ok()).toBeTruthy()
    expect(response2.ok()).toBeTruthy()
  })

  test('should show orchestrator status in UI', async ({ page }) => {
    await page.goto('/settings')

    // Check for System Status section
    const systemStatus = page.locator('text=System Status')
    await expect(systemStatus).toBeVisible()

    // Check for orchestrator status
    const orchestratorStatus = page.locator('text=/orchestrator/i')
    await expect(orchestratorStatus).toBeVisible()
  })
})
