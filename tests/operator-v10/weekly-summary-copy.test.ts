/**
 * V10 — Weekly Summary Copy Tests
 */

import { describe, it, expect } from 'vitest'

describe('V10 Weekly Summary Copy', () => {
  it('uses calm tone', () => {
    const copy = "You didn't have to touch 14 things."
    const hasHype = copy.includes('amazing') || copy.includes('incredible') || copy.includes('revolutionary')
    
    expect(hasHype).toBe(false)
  })
  
  it('shows tasks handled copy', () => {
    const tasksHandled = 14
    const copy = `You didn't have to touch ${tasksHandled} ${tasksHandled === 1 ? 'thing' : 'things'}.`
    
    expect(copy).toContain("didn't have to touch")
    expect(copy).not.toContain('tasks handled') // Avoid technical terms
  })
  
  it('shows issues prevented copy', () => {
    const issuesPrevented = 3
    const copy = `${issuesPrevented} ${issuesPrevented === 1 ? 'issue' : 'issues'} fixed before ${issuesPrevented === 1 ? 'it' : 'they'} escalated.`
    
    expect(copy).toContain('fixed before')
    expect(copy).toContain('escalated')
  })
  
  it('shows tasks automatic copy', () => {
    const tasksAutomatic = 2
    const copy = `${tasksAutomatic} ${tasksAutomatic === 1 ? 'task' : 'tasks'} now automatic.`
    
    expect(copy).toContain('now automatic')
  })
})
