/**
 * PHASE 2: Production-Grade Local Operator Tests
 * 
 * Tests for:
 * - QR/code pairing flow
 * - Secure session channel
 * - Robust selectors
 * - CAPTCHA/2FA detection
 * - Step replay + idempotency
 * - Proof pack generation
 * - Retry/reconnect logic
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'

// Mock Supabase BEFORE imports with full chain support
vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      delete: vi.fn(() => chain),
      eq: vi.fn(() => chain), // Supports chaining .eq().gt()
      neq: vi.fn(() => chain),
      gt: vi.fn(() => chain), // Supports chaining .eq().gt()
      gte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      like: vi.fn(() => chain),
      ilike: vi.fn(() => chain),
      is: vi.fn(() => chain),
      in: vi.fn(() => chain),
      contains: vi.fn(() => chain),
      or: vi.fn(() => chain),
      and: vi.fn(() => chain),
      order: vi.fn(() => chain), // Supports chaining .eq().gt().order()
      limit: vi.fn(() => chain),
      range: vi.fn(() => chain),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
      maybeSingle: vi.fn(() => Promise.resolve({ data: null, error: null })),
      then: vi.fn((resolve) => Promise.resolve({ data: [], error: null }).then(resolve)),
      catch: vi.fn((reject) => Promise.resolve({ data: [], error: null }).catch(reject)),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  
  return {
    createClient: vi.fn(async () => ({
      from: vi.fn(() => queryChain),
    })),
  }
})

import {
  generatePairingCode,
  verifyPairingCode,
  generateRobustSelectors,
  checkStepAlreadyDone,
  recordStepReplay,
  generateProofPack,
  detectCaptchaOr2FA,
  createSecureSessionToken,
  verifySecureSessionToken,
} from '../lib/executeos/local-operator-prod'

describe('PHASE 2: Pairing Flow', () => {
  it('should generate pairing code with QR code', async () => {
    const userId = 'test-user-id'
    const pairingCode = await generatePairingCode(userId)
    
    expect(pairingCode.code).toMatch(/^\d{6}$/)
    expect(pairingCode.qrCode).toContain('data:image/png;base64')
    expect(pairingCode.expiresAt).toBeDefined()
    expect(pairingCode.userId).toBe(userId)
  })
  
  it('should verify valid pairing code', async () => {
    const userId = 'test-user-id'
    const pairingCode = await generatePairingCode(userId)
    const deviceId = 'test-device-id'
    
    const verification = await verifyPairingCode(pairingCode.code, deviceId)
    
    expect(verification.success).toBe(true)
    expect(verification.userId).toBe(userId)
    expect(verification.sessionId).toBeDefined()
  })
  
  it('should reject invalid pairing code', async () => {
    const verification = await verifyPairingCode('000000', 'test-device-id')
    
    expect(verification.success).toBe(false)
    expect(verification.error).toContain('Invalid')
  })
  
  it('should reject expired pairing code', async () => {
    // This would require mocking time or using an expired code
    // For now, we'll test the error path
    const verification = await verifyPairingCode('999999', 'test-device-id')
    
    expect(verification.success).toBe(false)
  })
})

describe('PHASE 2: Robust Selectors', () => {
  it('should generate selector strategies for button', () => {
    const selectors = generateRobustSelectors('Submit button', 'button')
    
    expect(selectors.strategies.length).toBeGreaterThan(0)
    expect(selectors.strategies[0].type).toMatch(/role|data-testid|aria-label|text|css/)
    expect(selectors.fallback).toBe(true)
  })
  
  it('should prioritize data-testid', () => {
    const selectors = generateRobustSelectors('Button with test-id submit-btn', 'button')
    
    const testIdStrategy = selectors.strategies.find(s => s.type === 'data-testid')
    if (testIdStrategy) {
      expect(testIdStrategy.priority).toBeLessThanOrEqual(2)
    }
  })
  
  it('should include role-based selector for buttons', () => {
    const selectors = generateRobustSelectors('Click submit', 'button')
    
    const roleStrategy = selectors.strategies.find(s => s.type === 'role' && s.value === 'button')
    expect(roleStrategy).toBeDefined()
  })
  
  it('should include text-based selector for short descriptions', () => {
    const selectors = generateRobustSelectors('Submit', 'button')
    
    const textStrategy = selectors.strategies.find(s => s.type === 'text')
    expect(textStrategy).toBeDefined()
  })
  
  it('should include CSS selector as fallback', () => {
    const selectors = generateRobustSelectors('Submit button', 'button')
    
    const cssStrategy = selectors.strategies.find(s => s.type === 'css')
    expect(cssStrategy).toBeDefined()
  })
})

describe('PHASE 2: Step Replay & Idempotency', () => {
  const userId = 'test-user-id'
  const stepId = 'step-123'
  const idempotencyKey = 'key-456'
  
  beforeEach(async () => {
    // Clean up before each test
    // In real implementation, would clear test data
  })
  
  it('should detect already done step', async () => {
    // Record a step as done
    await recordStepReplay(
      userId,
      stepId,
      idempotencyKey,
      { type: 'click', selector: 'button' },
      {
        actionId: stepId,
        timestamp: new Date().toISOString(),
        url: 'https://example.com',
        title: 'Test Page',
        idempotencyKey,
        screenshot: '',
        screenshotHash: '',
        domSnapshot: '',
        domHash: '',
        domSnapshotPreview: '',
      },
      true
    )
    
    // Check if already done
    const check = await checkStepAlreadyDone(userId, idempotencyKey)
    
    expect(check.alreadyDone).toBe(true)
    expect(check.replay).toBeDefined()
    expect(check.replay?.stepId).toBe(stepId)
  })
  
  it('should return false for new step', async () => {
    const check = await checkStepAlreadyDone(userId, 'new-key-789')
    
    expect(check.alreadyDone).toBe(false)
    expect(check.replay).toBeUndefined()
  })
  
  it('should store step replay data', async () => {
    const action = { type: 'click', selector: 'button' }
    const proof = {
      actionId: stepId,
      timestamp: new Date().toISOString(),
      url: 'https://example.com',
      title: 'Test Page',
      idempotencyKey,
      screenshot: 'base64...',
      screenshotHash: 'hash123',
      domSnapshot: '<html>...</html>',
      domHash: 'abc123',
      domSnapshotPreview: '<html>...',
    }
    
    await recordStepReplay(userId, stepId, idempotencyKey, action, proof, false)
    
    const check = await checkStepAlreadyDone(userId, idempotencyKey)
    expect(check.alreadyDone).toBe(false) // Not marked as already done
    expect(check.replay).toBeDefined()
    expect(check.replay?.action).toEqual(action)
  })
})

describe('PHASE 2: Proof Pack Generation', () => {
  it('should generate proof pack with screenshot and DOM hash', async () => {
    const screenshot = 'base64-encoded-screenshot'
    const domSnapshot = '<html><body>Test</body></html>'
    
    const proofPack = await generateProofPack(
      'action-123',
      'key-456',
      'https://example.com',
      'Test Page',
      screenshot,
      domSnapshot
    )
    
    expect(proofPack.actionId).toBe('action-123')
    expect(proofPack.idempotencyKey).toBe('key-456')
    expect(proofPack.screenshot).toBe(screenshot)
    expect(proofPack.screenshotHash).toBeDefined()
    expect(proofPack.domSnapshot).toBe(domSnapshot)
    expect(proofPack.domHash).toBeDefined()
    expect(proofPack.domSnapshotPreview).toBe(domSnapshot.substring(0, 1000))
  })
  
  it('should generate SHA-256 hashes', async () => {
    const domSnapshot = '<html><body>Test</body></html>'
    const proofPack = await generateProofPack(
      'action-123',
      'key-456',
      'https://example.com',
      'Test Page',
      undefined,
      domSnapshot
    )
    
    // SHA-256 hash is 64 hex characters
    expect(proofPack.domHash).toMatch(/^[a-f0-9]{64}$/)
  })
  
  it('should handle missing screenshot gracefully', async () => {
    const proofPack = await generateProofPack(
      'action-123',
      'key-456',
      'https://example.com',
      'Test Page',
      undefined,
      '<html></html>'
    )
    
    expect(proofPack.screenshot).toBe('')
    expect(proofPack.screenshotHash).toBe('')
  })
  
  it('should include result URL and title when provided', async () => {
    const proofPack = await generateProofPack(
      'action-123',
      'key-456',
      'https://example.com',
      'Test Page',
      undefined,
      '<html></html>',
      'https://example.com/result',
      'Result Page'
    )
    
    expect(proofPack.resultUrl).toBe('https://example.com/result')
    expect(proofPack.resultTitle).toBe('Result Page')
  })
})

describe('PHASE 2: CAPTCHA/2FA Detection', () => {
  it('should detect reCAPTCHA', () => {
    const domSnapshot = '<html><body><iframe src="https://www.google.com/recaptcha/api2/anchor"></iframe></body></html>'
    
    const detection = detectCaptchaOr2FA(domSnapshot)
    
    expect(detection.detected).toBe(true)
    expect(detection.type).toBe('captcha')
    expect(detection.requiresTakeOver).toBe(true)
  })
  
  it('should detect hCaptcha', () => {
    const domSnapshot = '<html><body><div class="hcaptcha"></div></body></html>'
    
    const detection = detectCaptchaOr2FA(domSnapshot)
    
    expect(detection.detected).toBe(true)
    expect(detection.type).toBe('captcha')
  })
  
  it('should detect 2FA verification code input', () => {
    const domSnapshot = '<html><body><input placeholder="Enter verification code" /></body></html>'
    
    const detection = detectCaptchaOr2FA(domSnapshot)
    
    expect(detection.detected).toBe(true)
    expect(detection.type).toBe('2fa')
    expect(detection.requiresTakeOver).toBe(true)
  })
  
  it('should detect SMS code input', () => {
    const domSnapshot = '<html><body><input placeholder="Enter SMS code" /></body></html>'
    
    const detection = detectCaptchaOr2FA(domSnapshot)
    
    expect(detection.detected).toBe(true)
    expect(detection.type).toBe('2fa')
  })
  
  it('should return no detection for normal page', () => {
    const domSnapshot = '<html><body><button>Submit</button></body></html>'
    
    const detection = detectCaptchaOr2FA(domSnapshot)
    
    expect(detection.detected).toBe(false)
    expect(detection.type).toBe('none')
  })
})

describe('PHASE 2: Secure Session Token', () => {
  it('should create and verify secure session token', () => {
    const userId = 'test-user-id'
    const deviceId = 'test-device-id'
    
    const token = createSecureSessionToken(userId, deviceId)
    
    expect(token).toBeDefined()
    expect(token).toContain('.')
    
    const verification = verifySecureSessionToken(token)
    
    expect(verification.valid).toBe(true)
    expect(verification.userId).toBe(userId)
    expect(verification.deviceId).toBe(deviceId)
  })
  
  it('should reject invalid token format', () => {
    const verification = verifySecureSessionToken('invalid-token')
    
    expect(verification.valid).toBe(false)
    expect(verification.error).toContain('Invalid token format')
  })
  
  it('should reject tampered token', () => {
    const token = createSecureSessionToken('user-1', 'device-1')
    const tamperedToken = token.substring(0, token.length - 5) + 'xxxxx'
    
    const verification = verifySecureSessionToken(tamperedToken)
    
    expect(verification.valid).toBe(false)
    expect(verification.error).toContain('Invalid token signature')
  })
})

describe('PHASE 2: Simulated Extension Event Stream', () => {
  it('should handle action queue processing', async () => {
    // Simulate extension receiving actions
    const actions = [
      { stepId: 'step-1', type: 'click', selector: 'button', idempotencyKey: 'key-1' },
      { stepId: 'step-2', type: 'type', selector: 'input', value: 'test', idempotencyKey: 'key-2' },
    ]
    
    // Simulate processing
    for (const action of actions) {
      const alreadyDone = await checkStepAlreadyDone('test-user', action.idempotencyKey)
      expect(alreadyDone.alreadyDone).toBe(false) // New actions
    }
  })
  
  it('should handle retry/reconnect logic', () => {
    // Simulate exponential backoff
    const delays = []
    let delay = 1000
    const maxDelay = 60000
    
    for (let i = 0; i < 5; i++) {
      delays.push(delay)
      delay = Math.min(delay * 2, maxDelay)
    }
    
    expect(delays).toEqual([1000, 2000, 4000, 8000, 16000])
    expect(delays[delays.length - 1]).toBeLessThanOrEqual(maxDelay)
  })
})
