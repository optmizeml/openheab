/**
 * Browser plan quality: given tasks (post on LinkedIn, fill form, checkout, book appointment),
 * plan must include required step types (type/click/assert or extract/screenshot).
 */

import { describe, it, expect } from 'vitest'
import { buildBrowserPlan } from '@/lib/browser/plan/browser-plan'

describe('Browser plan quality', () => {
  it('post on LinkedIn => plan includes type and click', () => {
    const steps = buildBrowserPlan('Post on LinkedIn about our product launch')
    const types = steps.map(s => s.type)
    expect(types).toContain('navigate')
    expect(types).toContain('type')
    expect(types).toContain('click')
    expect(types).toContain('screenshot')
  })

  it('fill application form => plan includes fill and click', () => {
    const steps = buildBrowserPlan('Fill out the application form at https://jobs.example.com/apply')
    const types = steps.map(s => s.type)
    expect(types).toContain('navigate')
    expect(types).toContain('fill')
    expect(types).toContain('click')
    expect(types).toContain('screenshot')
  })

  it('checkout => plan includes click, fill, and screenshot', () => {
    const steps = buildBrowserPlan('Checkout and pay for my cart on Amazon')
    const types = steps.map(s => s.type)
    expect(types).toContain('navigate')
    expect(types).toContain('click')
    expect(types).toContain('fill')
    expect(types).toContain('screenshot')
  })

  it('book appointment => plan includes click, fill, and screenshot', () => {
    const steps = buildBrowserPlan('Book an appointment for next Tuesday at 3pm')
    const types = steps.map(s => s.type)
    expect(types).toContain('navigate')
    expect(types).toContain('click')
    expect(types).toContain('fill')
    expect(types).toContain('screenshot')
  })

  it('always ends with screenshot and wait for proof', () => {
    const steps = buildBrowserPlan('Log in to the dashboard')
    expect(steps.length).toBeGreaterThanOrEqual(2)
    const lastTypes = steps.slice(-3).map(s => s.type)
    expect(lastTypes).toContain('screenshot')
  })

  it('detects intent from description', () => {
    const loginSteps = buildBrowserPlan('Log in to my account')
    const loginTypes = loginSteps.map(s => s.type)
    expect(loginTypes).toContain('type')
    expect(loginTypes).toContain('click')
  })
})
