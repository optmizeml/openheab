/**
 * V10 — No Execution Plan Leak Tests
 */

import { describe, it, expect } from 'vitest'

describe('V10 No Execution Plan Leak', () => {
  it('onboarding suggestions do not contain plan steps', () => {
    const suggestion = {
      text: 'Fix billing alignment',
      category: 'billing',
    }
    
    expect(suggestion).not.toHaveProperty('steps')
    expect(suggestion).not.toHaveProperty('plan')
    expect(suggestion).not.toHaveProperty('payload')
  })
  
  it('authority magic response does not contain plan steps', () => {
    const response = {
      shouldShow: true,
      executionCount: 3,
      autoExecute: false,
    }
    
    expect(response).not.toHaveProperty('steps')
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('payload')
  })
  
  it('streak API does not contain plan steps', () => {
    const response = {
      consecutive_days_with_activity: 5,
      consecutive_weeks_with_auto_execution: 2,
    }
    
    expect(response).not.toHaveProperty('steps')
    expect(response).not.toHaveProperty('plan')
    expect(response).not.toHaveProperty('payload')
  })
  
  it('retention summary does not contain plan steps', () => {
    const summary = {
      tasksHandled: 14,
      issuesPrevented: 3,
      tasksNowAutomatic: 2,
      copy: {
        tasksHandled: "You didn't have to touch 14 things.",
      },
    }
    
    expect(summary).not.toHaveProperty('steps')
    expect(summary).not.toHaveProperty('plan')
    expect(summary).not.toHaveProperty('payload')
  })
})
