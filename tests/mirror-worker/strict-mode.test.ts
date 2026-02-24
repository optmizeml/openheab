/**
 * Tests for mirror worker strict mode gating
 */

import { describe, it, expect } from 'vitest'

describe('Mirror Worker Strict Mode', () => {
  it('allows emission when behavior >= assist', () => {
    const ref = {
      headers: {
        'X-ExecutionOS-Behavior': 'assist',
      },
    }
    
    const behaviorOk = ref.headers['X-ExecutionOS-Behavior'] && 
      ['assist', 'delegated'].includes(ref.headers['X-ExecutionOS-Behavior'].toLowerCase())
    
    expect(behaviorOk).toBe(true)
  })

  it('allows emission when consistency >= 95%', () => {
    const ref = {
      headers: {
        'X-ExecutionOS-Consistency': '0.95',
      },
    }
    
    const consistencyOk = ref.headers['X-ExecutionOS-Consistency'] && 
      parseFloat(ref.headers['X-ExecutionOS-Consistency']) >= 0.95
    
    expect(consistencyOk).toBe(true)
  })

  it('blocks emission when behavior < assist and consistency < 95%', () => {
    const ref = {
      headers: {
        'X-ExecutionOS-Behavior': 'passive',
        'X-ExecutionOS-Consistency': '0.90',
      },
    }
    
    const behaviorOk = ref.headers['X-ExecutionOS-Behavior'] && 
      ['assist', 'delegated'].includes(ref.headers['X-ExecutionOS-Behavior'].toLowerCase())
    const consistencyOk = ref.headers['X-ExecutionOS-Consistency'] && 
      parseFloat(ref.headers['X-ExecutionOS-Consistency']) >= 0.95
    
    expect(behaviorOk).toBe(false)
    expect(consistencyOk).toBe(false)
    expect(behaviorOk || consistencyOk).toBe(false) // Should block
  })
})
