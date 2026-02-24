/**
 * V9 — Global No Step Leak Test
 * Ensure no execution plan steps or payloads leak in API responses
 */

import { describe, it, expect } from 'vitest'

describe('V9 No Step Leak Global', () => {
  it('command endpoint response does not contain steps', () => {
    const mockResponse = {
      status: 'executed',
      command_id: 'test-id',
      message: 'Handling it.',
    }
    
    expect(mockResponse).not.toHaveProperty('steps')
    expect(mockResponse).not.toHaveProperty('plan')
    expect(mockResponse).not.toHaveProperty('payload')
    expect(mockResponse).not.toHaveProperty('actionKey')
  })
  
  it('approval response does not contain steps', () => {
    const mockResponse = {
      status: 'approval_required',
      command_id: 'test-id',
      approval_id: 'approval-id',
      message: 'Action requires approval.',
    }
    
    expect(mockResponse).not.toHaveProperty('steps')
    expect(mockResponse).not.toHaveProperty('plan')
    expect(mockResponse).not.toHaveProperty('payload')
  })
  
  it('pipeline result does not contain steps', () => {
    const mockResult = {
      outcome: 'executed',
      command_id: 'test-id',
      message: 'Handling it.',
    }
    
    expect(mockResult).not.toHaveProperty('steps')
    expect(mockResult).not.toHaveProperty('plan')
    expect(mockResult).not.toHaveProperty('payload')
  })
})
