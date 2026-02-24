/**
 * Browser Reliability Pack
 * 
 * Enhanced reliability features for browser operator
 */

import { Page } from 'playwright'

export interface SelectorStrategy {
  type: 'css' | 'xpath' | 'role' | 'text'
  value: string
}

export interface RetryConfig {
  maxRetries: number
  delays: number[]
  jitter: boolean
}

/**
 * Try multiple selector strategies
 */
export async function trySelectors(
  page: Page,
  strategies: SelectorStrategy[],
  action: 'click' | 'fill' | 'extract',
  value?: string
): Promise<{ success: boolean; usedStrategy?: SelectorStrategy }> {
  for (const strategy of strategies) {
    try {
      let element = null

      switch (strategy.type) {
        case 'css':
          element = await page.$(strategy.value)
          break
        case 'xpath':
          element = await page.locator(`xpath=${strategy.value}`).first()
          break
        case 'role':
          element = await page.getByRole(strategy.value as any).first()
          break
        case 'text':
          element = await page.getByText(strategy.value).first()
          break
      }

      if (element) {
        const isVisible = await element.isVisible()
        if (isVisible) {
          switch (action) {
            case 'click':
              await element.click()
              break
            case 'fill':
              if (value) await element.fill(value)
              break
            case 'extract':
              // Just verify element exists
              break
          }
          return { success: true, usedStrategy: strategy }
        }
      }
    } catch (error) {
      // Try next strategy
      continue
    }
  }

  return { success: false }
}

/**
 * Retry with jitter
 */
export async function retryWithJitter<T>(
  fn: () => Promise<T>,
  config: RetryConfig = {
    maxRetries: 3,
    delays: [1000, 2000, 5000],
    jitter: true,
  }
): Promise<T> {
  let lastError: Error | null = null

  for (let i = 0; i < config.maxRetries; i++) {
    try {
      return await fn()
    } catch (error: any) {
      lastError = error
      
      if (i < config.maxRetries - 1) {
        const delay = config.delays[i] || config.delays[config.delays.length - 1]
        const jitter = config.jitter ? Math.random() * 0.3 * delay : 0
        await new Promise(resolve => setTimeout(resolve, delay + jitter))
      }
    }
  }

  throw lastError || new Error('Retry failed')
}

/**
 * Auto-screenshot on every step
 */
export async function screenshotStep(
  page: Page,
  stepName: string
): Promise<string> {
  const screenshot = (await page.screenshot()).toString('base64')
  // Store screenshot with step name for later retrieval
  return screenshot
}

/**
 * Generate selector strategies for a field
 */
export function generateSelectorStrategies(fieldName: string, fieldType?: string): SelectorStrategy[] {
  const strategies: SelectorStrategy[] = []

  // CSS selectors
  strategies.push({ type: 'css', value: `[name="${fieldName}"]` })
  strategies.push({ type: 'css', value: `[id="${fieldName}"]` })
  strategies.push({ type: 'css', value: `[placeholder*="${fieldName}"]` })
  
  if (fieldType) {
    strategies.push({ type: 'css', value: `input[type="${fieldType}"]` })
  }

  // Role-based (for buttons)
  if (fieldName.toLowerCase().includes('submit') || fieldName.toLowerCase().includes('button')) {
    strategies.push({ type: 'role', value: 'button' })
  }

  // Text-based (for labels/buttons)
  strategies.push({ type: 'text', value: fieldName })

  return strategies
}
