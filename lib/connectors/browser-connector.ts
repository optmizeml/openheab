/**
 * Browser Connector
 * 
 * Universal fallback connector using Playwright
 * Used when no native connector exists or API permissions are missing
 */

import { BaseConnector } from './base-connector'
import { ConnectorType, ConnectorCapability, ConnectorProof } from './types'
import { chromium, Browser, Page } from 'playwright'

export interface BrowserConnectorConfig {
  headless?: boolean
  timeout?: number
  screenshotOnAction?: boolean
}

export class BrowserConnector extends BaseConnector {
  id = 'browser'
  type: ConnectorType = 'browser'
  name = 'Browser Operator'
  description = 'Universal fallback for any web application'
  
  capabilities: ConnectorCapability[] = [
    {
      id: 'browser.fill_form',
      name: 'Fill Form',
      description: 'Fill form fields on any website',
      inputSchema: {
        url: 'string',
        selectors: 'object',
        values: 'object',
      },
      outputSchema: {
        success: 'boolean',
        screenshot: 'string',
      },
      riskLevel: 'medium',
      requiresApproval: true,
    },
    {
      id: 'browser.submit',
      name: 'Submit Form',
      description: 'Submit a form on any website',
      inputSchema: {
        url: 'string',
        selector: 'string',
      },
      outputSchema: {
        success: 'boolean',
        screenshot: 'string',
        resultUrl: 'string',
      },
      riskLevel: 'high',
      requiresApproval: true,
    },
    {
      id: 'browser.click',
      name: 'Click Element',
      description: 'Click any element on a webpage',
      inputSchema: {
        url: 'string',
        selector: 'string',
      },
      outputSchema: {
        success: 'boolean',
        screenshot: 'string',
      },
      riskLevel: 'low',
      requiresApproval: false,
    },
    {
      id: 'browser.extract',
      name: 'Extract Data',
      description: 'Extract data from any webpage',
      inputSchema: {
        url: 'string',
        selectors: 'object',
      },
      outputSchema: {
        data: 'object',
      },
      riskLevel: 'low',
      requiresApproval: false,
    },
  ]

  private browser: Browser | null = null
  private userSessions: Map<string, Page> = new Map()

  constructor(private config: BrowserConnectorConfig = {}) {
    super()
    this.config = {
      headless: config.headless ?? true,
      timeout: config.timeout ?? 30000,
      screenshotOnAction: config.screenshotOnAction ?? true,
    }
  }

  async connect(userId: string, config?: any): Promise<{ success: boolean; error?: string }> {
    try {
      if (!this.browser) {
        this.browser = await chromium.launch({
          headless: this.config.headless,
        })
      }

      // Create or get user session
      if (!this.userSessions.has(userId)) {
        const page = await this.browser.newPage()
        this.userSessions.set(userId, page)
      }

      this.status = 'connected'
      this.lastCheck = new Date().toISOString()
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  async healthCheck(userId: string): Promise<{ healthy: boolean; error?: string }> {
    try {
      if (!this.browser) {
        await this.connect(userId)
      }

      const page = this.userSessions.get(userId)
      if (!page) {
        return { healthy: false, error: 'No active session' }
      }

      // Test by navigating to a simple page
      await page.goto('https://example.com', { timeout: 5000 })
      this.status = 'connected'
      this.lastCheck = new Date().toISOString()
      return { healthy: true }
    } catch (error: any) {
      this.status = 'error'
      return { healthy: false, error: error.message }
    }
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    const health = await this.healthCheck(userId)
    if (!health.healthy) {
      return { success: false, error: health.error || 'Browser not available' }
    }

    const page = this.userSessions.get(userId)
    if (!page) {
      return { success: false, error: 'No active browser session' }
    }

    try {
      let result: any
      let screenshot: string | undefined

      switch (action) {
        case 'browser.fill_form':
          result = await this.fillForm(page, payload)
          break
        case 'browser.submit':
          result = await this.submitForm(page, payload)
          break
        case 'browser.click':
          result = await this.clickElement(page, payload)
          break
        case 'browser.extract':
          result = await this.extractData(page, payload)
          break
        default:
          return { success: false, error: `Unknown action: ${action}` }
      }

      // Take screenshot if configured
      if (this.config.screenshotOnAction) {
        screenshot = (await page.screenshot()).toString('base64')
      }

      // Check for captcha/2FA/login issues
      const detection = await this.detectCaptcha(page)
      if (detection.detected) {
        return {
          success: false,
          error: detection.message,
        }
      }

      const proof = this.generateProof(
        `action_${Date.now()}`,
        action,
        payload,
        result,
        undefined,
        payload.url,
        screenshot
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  private async fillForm(page: Page, payload: { url: string; selectors: Record<string, string>; values: Record<string, any> }): Promise<any> {
    await page.goto(payload.url, { waitUntil: 'networkidle' })
    
    // Try multiple selector strategies for each field
    for (const [field, primarySelector] of Object.entries(payload.selectors)) {
      const value = payload.values[field]
      if (!value) continue

      // Try primary selector first
      let filled = false
      try {
        await page.fill(primarySelector, value, { timeout: 2000 })
        filled = true
      } catch (error) {
        // Try fallback selectors
        const fallbackSelectors = [
          `[name="${field}"]`,
          `[id="${field}"]`,
          `[placeholder*="${field}"]`,
          `input[type="text"]`,
          `input[type="email"]`,
        ]

        for (const fallback of fallbackSelectors) {
          try {
            await page.fill(fallback, value, { timeout: 1000 })
            filled = true
            break
          } catch {
            // Try next fallback
          }
        }
      }

      if (!filled) {
        throw new Error(`Could not fill field ${field} with any selector strategy`)
      }
    }

    return { success: true, filled: Object.keys(payload.selectors) }
  }

  private async submitForm(page: Page, payload: { url: string; selector: string }): Promise<any> {
    await page.goto(payload.url, { waitUntil: 'networkidle' })
    
    // Double-guard: Take screenshot before submit
    const beforeScreenshot = (await page.screenshot()).toString('base64')
    
    // Check for submit button with multiple strategies
    let clicked = false
    const submitSelectors = [
      payload.selector,
      'button[type="submit"]',
      'input[type="submit"]',
      'button:has-text("submit")',
      'button:has-text("send")',
      'button:has-text("post")',
    ]

    for (const selector of submitSelectors) {
      try {
        const element = await page.$(selector)
        if (element && (await element.isVisible())) {
          await element.click()
          clicked = true
          break
        }
      } catch {
        // Try next selector
      }
    }

    if (!clicked) {
      throw new Error('Could not find submit button with any selector strategy')
    }

    // Wait for navigation with timeout
    try {
      await page.waitForNavigation({ waitUntil: 'networkidle', timeout: 10000 })
    } catch {
      // Navigation timeout, but might have submitted
    }
    
    // Take screenshot after submit
    const afterScreenshot = (await page.screenshot()).toString('base64')
    
    return {
      success: true,
      resultUrl: page.url(),
      beforeScreenshot,
      afterScreenshot,
    }
  }

  private async clickElement(page: Page, payload: { url: string; selector: string }): Promise<any> {
    await page.goto(payload.url, { waitUntil: 'networkidle' })
    await page.click(payload.selector)
    
    return { success: true }
  }

  private async extractData(page: Page, payload: { url: string; selectors: Record<string, string> }): Promise<any> {
    await page.goto(payload.url, { waitUntil: 'networkidle' })
    
    const data: Record<string, any> = {}
    for (const [key, selector] of Object.entries(payload.selectors)) {
      const element = await page.$(selector)
      if (element) {
        data[key] = await element.textContent()
      }
    }

    return { data }
  }

  private async detectCaptcha(page: Page): Promise<{
    detected: boolean
    type: 'captcha' | '2fa' | 'login_expired' | 'cookie_banner' | 'robot_check' | null
    message: string
  }> {
    // Check for common captcha indicators
    const captchaSelectors = [
      '[data-captcha]',
      '.g-recaptcha',
      '#captcha',
      '[class*="captcha"]',
      '[id*="captcha"]',
      'iframe[src*="recaptcha"]',
      'iframe[src*="hcaptcha"]',
    ]

    for (const selector of captchaSelectors) {
      const element = await page.$(selector)
      if (element) {
        return {
          detected: true,
          type: 'captcha',
          message: 'CAPTCHA detected. Please complete the CAPTCHA, then I can continue.',
        }
      }
    }

    // Check for 2FA indicators
    const twoFactorSelectors = [
      '[name*="code"]',
      '[name*="otp"]',
      '[name*="2fa"]',
      '[placeholder*="code"]',
      '[placeholder*="OTP"]',
      '[placeholder*="verification code"]',
    ]

    for (const selector of twoFactorSelectors) {
      const element = await page.$(selector)
      if (element && (await element.isVisible())) {
        return {
          detected: true,
          type: '2fa',
          message: '2FA code required. Please enter your verification code, then I can continue.',
        }
      }
    }

    // Check for login expired
    const loginExpiredIndicators = [
      'text="sign in"',
      'text="log in"',
      'text="session expired"',
      '[href*="login"]',
      '[href*="signin"]',
    ]

    const pageText = await page.textContent('body') || ''
    const lowerText = pageText.toLowerCase()
    if (lowerText.includes('sign in') || lowerText.includes('log in') || lowerText.includes('session expired')) {
      return {
        detected: true,
        type: 'login_expired',
        message: 'Login session expired. Please sign in again, then I can continue.',
      }
    }

    // Check for cookie banner
    const cookieBannerSelectors = [
      '[id*="cookie"]',
      '[class*="cookie"]',
      '[data-cookie]',
      'text="accept cookies"',
      'text="cookie policy"',
    ]

    for (const selector of cookieBannerSelectors) {
      const element = await page.$(selector)
      if (element && (await element.isVisible())) {
        return {
          detected: true,
          type: 'cookie_banner',
          message: 'Cookie banner detected. Please accept cookies, then I can continue.',
        }
      }
    }

    // Check for "are you a robot" pages
    const robotCheckIndicators = [
      'text="are you a robot"',
      'text="verify you are human"',
      'text="security check"',
    ]

    if (robotCheckIndicators.some(indicator => lowerText.includes(indicator.toLowerCase()))) {
      return {
        detected: true,
        type: 'robot_check',
        message: 'Robot check detected. Please complete the verification, then I can continue.',
      }
    }

    return {
      detected: false,
      type: null,
      message: '',
    }
  }

  async getProof(actionId: string): Promise<ConnectorProof | null> {
    // Proof is generated inline, but could be stored in DB
    return null
  }

  async disconnect(userId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const page = this.userSessions.get(userId)
      if (page) {
        await page.close()
        this.userSessions.delete(userId)
      }

      if (this.userSessions.size === 0 && this.browser) {
        await this.browser.close()
        this.browser = null
      }

      this.status = 'disconnected'
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
