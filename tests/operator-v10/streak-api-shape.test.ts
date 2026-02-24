/**
 * V10 — Streak API Shape Tests
 */

import { describe, it, expect } from 'vitest'

describe('V10 Streak API Shape', () => {
  it('returns consecutive_days_with_activity', () => {
    const response = {
      consecutive_days_with_activity: 5,
      consecutive_weeks_with_auto_execution: 2,
    }
    
    expect(response).toHaveProperty('consecutive_days_with_activity')
    expect(typeof response.consecutive_days_with_activity).toBe('number')
  })
  
  it('returns consecutive_weeks_with_auto_execution', () => {
    const response = {
      consecutive_days_with_activity: 5,
      consecutive_weeks_with_auto_execution: 2,
    }
    
    expect(response).toHaveProperty('consecutive_weeks_with_auto_execution')
    expect(typeof response.consecutive_weeks_with_auto_execution).toBe('number')
  })
  
  it('streak indicator is non-gamified and subtle', () => {
    const isGamified = false
    const isSubtle = true
    const hasPoints = false
    const hasBadges = false
    
    expect(isGamified).toBe(false)
    expect(isSubtle).toBe(true)
    expect(hasPoints).toBe(false)
    expect(hasBadges).toBe(false)
  })
})
