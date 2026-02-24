/**
 * Runtime Node — Playwright Executor (Assist Mode)
 */

import { chromium, type Browser, type Page } from 'playwright'
import type { BrowserActionPlan } from '@/lib/sidecar/types'
import type { RuntimeConfig } from './types'

export interface ExecutionResult {
  success: boolean
  state?: string
  proofHash?: string
  errorCode?: string
  manualLoginRequired?: boolean
}

export class PlaywrightExecutor {
  private browser: Browser | null = null
  private config: RuntimeConfig
  private successes_7d: number = 0
  private fails_7d: number = 0
  private last_run_at: string | null = null
  private status: 'ready' | 'busy' | 'error' = 'ready'

  constructor(config: RuntimeConfig) {
    this.config = config
  }

  async init(): Promise<void> {
    if (this.browser) return

    const launchOptions: any = {
      headless: false,
    }

    if (this.config.browserProfilePath) {
      launchOptions.userDataDir = this.config.browserProfilePath
    }

    this.browser = await chromium.launch(launchOptions)
  }

  async execute(plan: BrowserActionPlan): Promise<ExecutionResult> {
    if (!this.browser) {
      await this.init()
    }

    this.status = 'busy'
    this.last_run_at = new Date().toISOString()

    const context = await this.browser!.newContext()
    const page = await context.newPage()

    try {
      for (const step of plan.steps) {
        if (step.type === 'navigate' && step.urlHint) {
          await page.goto(step.urlHint, { waitUntil: 'networkidle' })
          continue
        }

        if (step.type === 'findLandmarks') {
          // Landmark detection (simplified)
          await page.waitForTimeout(500)
          continue
        }

        if (step.type === 'click') {
          const selector = step.selector || step.landmarkId
          if (!selector) continue
          const el = await page.waitForSelector(selector, { timeout: 5000 })
          if (await this.isPasswordField(el)) {
            return {
              success: false,
              errorCode: 'password_field_detected',
              manualLoginRequired: true,
            }
          }
          await el.click()
          await page.waitForTimeout(500)
          continue
        }

        if (step.type === 'type') {
          const selector = step.selector || step.landmarkId
          if (!selector) continue
          const el = await page.waitForSelector(selector, { timeout: 5000 })
          if (await this.isPasswordField(el) || step.isCredentialField) {
            return {
              success: false,
              errorCode: 'password_field_detected',
              manualLoginRequired: true,
            }
          }
          await el.fill(step.value || '')
          await page.waitForTimeout(300)
          continue
        }

        if (step.type === 'select') {
          const selector = step.selector || step.landmarkId
          if (!selector) continue
          await page.selectOption(selector, step.value)
          await page.waitForTimeout(300)
          continue
        }

        if (step.type === 'assert') {
          const selector = step.selector
          const el = await page.waitForSelector(selector, { timeout: 5000 })
          if (step.expectedVisible !== undefined) {
            const visible = await el.isVisible()
            if (visible !== step.expectedVisible) {
              return {
                success: false,
                errorCode: 'assertion_failed',
              }
            }
          }
          if (step.expectedText) {
            const text = await el.textContent()
            if (!text?.includes(step.expectedText)) {
              return {
                success: false,
                errorCode: 'assertion_failed',
              }
            }
          }
          continue
        }
      }

      // Final state observation
      const state = await this.observeState(page)
      const proofHash = this.computeProofHash(page)

      const result = {
        success: true,
        state,
        proofHash,
      }
      this.successes_7d++
      this.status = 'ready'
      return result
    } catch (error: any) {
      this.fails_7d++
      this.status = 'error'
      return {
        success: false,
        errorCode: error.message || 'execution_error',
      }
    } finally {
      await context.close()
      if (this.status === 'error') {
        // Reset to ready after a delay
        setTimeout(() => {
          this.status = 'ready'
        }, 5000)
      }
    }
  }

  private async isPasswordField(element: any): Promise<boolean> {
    if (!element) return false
    const type = await element.getAttribute('type')
    const name = await element.getAttribute('name')
    const id = await element.getAttribute('id')
    return (
      type === 'password' ||
      (name && name.toLowerCase().includes('password')) ||
      (id && id.toLowerCase().includes('password'))
    )
  }

  private async observeState(page: Page): Promise<string> {
    try {
      const url = page.url()
      const title = await page.title()
      return `url:${url}|title:${title}`
    } catch {
      return 'unknown'
    }
  }

  private computeProofHash(page: Page): string {
    // Simplified: hash of URL + timestamp
    const url = page.url()
    const timestamp = Date.now()
    const crypto = require('crypto')
    return crypto.createHash('sha256').update(`${url}|${timestamp}`).digest('hex').slice(0, 16)
  }

  getStats(): {
    successes_7d: number
    fails_7d: number
    last_run_at: string | null
    status: 'ready' | 'busy' | 'error'
  } {
    return {
      successes_7d: this.successes_7d,
      fails_7d: this.fails_7d,
      last_run_at: this.last_run_at,
      status: this.status,
    }
  }

  getStats(): {
    successes_7d: number
    fails_7d: number
    last_run_at: string | null
    status: 'ready' | 'busy' | 'error'
  } {
    return {
      successes_7d: this.successes_7d,
      fails_7d: this.fails_7d,
      last_run_at: this.last_run_at,
      status: this.status,
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close()
      this.browser = null
    }
  }
}
