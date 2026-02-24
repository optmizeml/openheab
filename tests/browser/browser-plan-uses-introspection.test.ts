/**
 * When introspection is present, browser plan selectors MUST come from introspection
 * (no placeholder selectors for login/fill_form).
 */

import { describe, it, expect } from 'vitest'
import { buildBrowserPlan } from '@/lib/browser/plan/browser-plan'
import type { PageIntrospection } from '@/lib/browser/plan/page-introspection'

describe('Browser plan uses introspection', () => {
  it('login steps use only introspection selectors when introspection has loginIndicators', () => {
    const introspection: PageIntrospection = {
      url: 'https://app.example.com/login',
      title: 'Log in',
      loginIndicators: {
        hasEmailField: true,
        hasPasswordField: true,
        emailSelector: '#user-email',
        passwordSelector: '#user-password',
        submitSelector: 'button[type="submit"]',
      },
    }
    const steps = buildBrowserPlan('Log in to my account', { introspection })
    const typeSteps = steps.filter((s) => s.type === 'type')
    const clickSteps = steps.filter((s) => s.type === 'click')
    expect(typeSteps[0].selector).toEqual({ css: '#user-email' })
    expect(typeSteps[1].selector).toEqual({ css: '#user-password' })
    expect(clickSteps.some((c) => c.selector && 'css' in c.selector && c.selector.css === 'button[type="submit"]')).toBe(true)
    expect(steps.some((s) => s.selector && 'placeholder' in s.selector)).toBe(false)
  })

  it('fill_form steps use only introspection form selectors when forms provided', () => {
    const introspection: PageIntrospection = {
      url: 'https://example.com/apply',
      forms: [
        {
          fields: [
            { name: 'name', type: 'text', selector: 'input#name' },
            { name: 'email', type: 'email', selector: 'input#email' },
          ],
          submitButton: { text: 'Submit application', selector: '.btn-submit' },
        },
      ],
    }
    const steps = buildBrowserPlan('Fill out the application form', { introspection })
    const fillStep = steps.find((s) => s.type === 'fill')
    expect(fillStep?.value).toBeDefined()
    const clickStep = steps.find((s) => s.type === 'click' && s.selector && 'css' in s.selector)
    expect(clickStep?.selector).toEqual({ css: '.btn-submit' })
    expect(steps.filter((s) => s.humanTakeover === true).length).toBe(0)
  })
})
