import { describe, it, expect } from 'vitest'
import {
  generateDedupeKey,
  generateEmailReplyDedupeKey,
  generateCalendarResponseDedupeKey,
  generateSlackSendDedupeKey,
  normalizeContentForDedupe,
} from '@/lib/utils/dedupe-keys'

describe('Dedupe Key Generation', () => {
  describe('generateDedupeKey', () => {
    it('should generate deterministic keys for same inputs', () => {
      const params = {
        userId: 'user-123',
        actionType: 'email_reply',
        resourceId: 'msg-456',
        resourceType: 'message',
        intent: 'thanks',
        dayBucket: '2024-01-01',
      }

      const key1 = generateDedupeKey(params)
      const key2 = generateDedupeKey(params)

      expect(key1).toBe(key2)
      expect(key1).toHaveLength(32) // SHA256 hex substring
    })

    it('should generate different keys for different inputs', () => {
      const key1 = generateDedupeKey({
        userId: 'user-123',
        actionType: 'email_reply',
        resourceId: 'msg-456',
        intent: 'thanks',
      })

      const key2 = generateDedupeKey({
        userId: 'user-123',
        actionType: 'email_reply',
        resourceId: 'msg-789', // Different resource ID
        intent: 'thanks',
      })

      expect(key1).not.toBe(key2)
    })

    it('should handle missing optional parameters', () => {
      const key = generateDedupeKey({
        userId: 'user-123',
        actionType: 'email_reply',
      })

      expect(key).toBeDefined()
      expect(key).toHaveLength(32)
    })
  })

  describe('generateEmailReplyDedupeKey', () => {
    it('should generate consistent keys for same email reply', () => {
      const params = {
        userId: 'user-123',
        threadId: 'thread-456',
        normalizedReplyIntent: 'thanks for your email',
        dayBucket: '2024-01-01',
      }

      const key1 = generateEmailReplyDedupeKey(params)
      const key2 = generateEmailReplyDedupeKey(params)

      expect(key1).toBe(key2)
    })

    it('should generate different keys for different threads', () => {
      const key1 = generateEmailReplyDedupeKey({
        userId: 'user-123',
        threadId: 'thread-456',
        normalizedReplyIntent: 'thanks',
      })

      const key2 = generateEmailReplyDedupeKey({
        userId: 'user-123',
        threadId: 'thread-789',
        normalizedReplyIntent: 'thanks',
      })

      expect(key1).not.toBe(key2)
    })
  })

  describe('generateCalendarResponseDedupeKey', () => {
    it('should generate consistent keys for same calendar response', () => {
      const params = {
        userId: 'user-123',
        eventId: 'event-456',
        responseStatus: 'accept' as const,
      }

      const key1 = generateCalendarResponseDedupeKey(params)
      const key2 = generateCalendarResponseDedupeKey(params)

      expect(key1).toBe(key2)
    })

    it('should generate different keys for different response statuses', () => {
      const key1 = generateCalendarResponseDedupeKey({
        userId: 'user-123',
        eventId: 'event-456',
        responseStatus: 'accept',
      })

      const key2 = generateCalendarResponseDedupeKey({
        userId: 'user-123',
        eventId: 'event-456',
        responseStatus: 'decline',
      })

      expect(key1).not.toBe(key2)
    })
  })

  describe('generateSlackSendDedupeKey', () => {
    it('should generate consistent keys for same Slack message', () => {
      const params = {
        userId: 'user-123',
        channelId: 'channel-456',
        normalizedMessage: 'hello world',
        dayBucket: '2024-01-01',
      }

      const key1 = generateSlackSendDedupeKey(params)
      const key2 = generateSlackSendDedupeKey(params)

      expect(key1).toBe(key2)
    })
  })

  describe('normalizeContentForDedupe', () => {
    it('should normalize whitespace', () => {
      const normalized = normalizeContentForDedupe('Hello   World\n\nTest')
      expect(normalized).toBe('hello world test')
    })

    it('should normalize quotes', () => {
      const normalized = normalizeContentForDedupe('He said "Hello"')
      expect(normalized).toBe('he said "hello"')
    })

    it('should limit length to 100 characters', () => {
      const longText = 'a'.repeat(200)
      const normalized = normalizeContentForDedupe(longText)
      expect(normalized.length).toBeLessThanOrEqual(100)
    })

    it('should handle empty strings', () => {
      const normalized = normalizeContentForDedupe('')
      expect(normalized).toBe('')
    })
  })
})
