import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright Configuration
 * 
 * Includes default timeouts and navigation timeouts
 */
export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /\.spec\.ts$/, // Only run .spec.ts files in e2e
  
  // Timeout for each test
  timeout: 30000, // 30 seconds
  
  // Expect timeout
  expect: {
    timeout: 10000, // 10 seconds
  },
  
  // Global setup/teardown
  globalSetup: undefined,
  globalTeardown: undefined,
  
  // Test execution
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  
  // Reporter
  reporter: 'html',
  
  // Shared settings for all projects (use e2e script for dynamic port: npm run e2e)
  use: {
    baseURL: process.env.TEST_BASE_URL || 'http://localhost:3000',
    
    // Navigation timeout
    navigationTimeout: 20000, // 20 seconds
    
    // Action timeout
    actionTimeout: 10000, // 10 seconds
    
    // Trace
    trace: 'on-first-retry',
    
    // Screenshot
    screenshot: 'only-on-failure',
    
    // Video
    video: 'retain-on-failure',
  },

  // Projects for different browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ],

  // Web server configuration
  // Only start server in CI - in local dev, assume server is already running
  webServer: process.env.CI ? {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: false,
    timeout: 120000, // 2 minutes to start
    env: { NODE_ENV: 'test', TEST_AUTH_BYPASS: '1' },
  } : undefined,
})
