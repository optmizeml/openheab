/**
 * Proof Required Test
 * 
 * PHASE 2: Ensure every external action produces proof
 */

import { describe, it, expect } from 'vitest'
import { requiresProof, validateProof, generateProofAnchor } from '../../lib/executeos/proof-requirement'

describe('Proof Requirement', () => {
  describe('requiresProof', () => {
    it('should require proof for email.send', () => {
      expect(requiresProof('email.send')).toBe(true)
    })

    it('should require proof for browser.submit', () => {
      expect(requiresProof('browser.submit')).toBe(true)
    })

    it('should require proof for calendar.create', () => {
      expect(requiresProof('calendar.create')).toBe(true)
    })

    it('should not require proof for content.generate', () => {
      expect(requiresProof('content.generate')).toBe(false)
    })

    it('should not require proof for email.draft', () => {
      expect(requiresProof('email.draft')).toBe(false)
    })
  })

  describe('validateProof', () => {
    it('should validate proof for email.send with messageId', () => {
      const result = {
        success: true,
        messageId: 'msg_123',
      }
      
      const validation = validateProof('email.send', result)
      expect(validation.valid).toBe(true)
      expect(validation.proof).toBeDefined()
    })

    it('should fail validation for email.send without messageId', () => {
      const result = {
        success: true,
        // No messageId
      }
      
      const validation = validateProof('email.send', result)
      expect(validation.valid).toBe(false)
      expect(validation.missing.length).toBeGreaterThan(0)
    })

    it('should validate proof for calendar.create with eventId', () => {
      const result = {
        success: true,
        eventId: 'event_123',
      }
      
      const validation = validateProof('calendar.create', result)
      expect(validation.valid).toBe(true)
      expect(validation.proof).toBeDefined()
    })

    it('should validate proof for browser.submit with screenshot', () => {
      const result = {
        success: true,
        screenshot: 'base64...',
      }
      
      const validation = validateProof('browser.submit', result)
      expect(validation.valid).toBe(true)
      expect(validation.proof).toBeDefined()
    })
  })

  describe('generateProofAnchor', () => {
    it('should generate proof anchor for email.send', () => {
      const result = {
        success: true,
        messageId: 'msg_123',
      }
      
      const anchor = generateProofAnchor('email.send', result)
      expect(anchor).toBeDefined()
      expect(anchor?.type).toBe('id')
      expect(anchor?.value).toBe('msg_123')
    })

    it('should return null if proof is missing', () => {
      const result = {
        success: true,
        // No proof
      }
      
      const anchor = generateProofAnchor('email.send', result)
      expect(anchor).toBeNull()
    })
  })
})
