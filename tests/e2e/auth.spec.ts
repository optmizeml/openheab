import { test, expect } from '@playwright/test'

test.describe('Authentication Flow', () => {
  test('should login and redirect to onboarding if no profile', async ({ page }) => {
    await page.goto('/auth/login')

    // Fill login form (assuming test credentials)
    const email = process.env.TEST_USER_EMAIL || 'test@example.com'
    const password = process.env.TEST_USER_PASSWORD || 'testpassword'

    await page.fill('input[type="email"]', email)
    await page.fill('input[type="password"]', password)
    await page.click('button[type="submit"]')

    // Should redirect to onboarding or dashboard
    await expect(page).toHaveURL(/\/(onboarding|dashboard)/, { timeout: 10000 })
  })

  test('should show error on invalid credentials', async ({ page }) => {
    await page.goto('/auth/login')

    await page.fill('input[type="email"]', 'invalid@example.com')
    await page.fill('input[type="password"]', 'wrongpassword')
    await page.click('button[type="submit"]')

    // Should show error message
    await expect(page.locator('text=/error|invalid|incorrect/i')).toBeVisible({ timeout: 5000 })
  })

  test('should toggle between login and signup', async ({ page }) => {
    await page.goto('/auth/login')

    // Should start with login form
    await expect(page.locator('text=/sign in/i')).toBeVisible()

    // Toggle to signup
    await page.click('text=/don\'t have an account/i')

    // Should show signup form
    await expect(page.locator('text=/sign up/i')).toBeVisible()
  })
})
