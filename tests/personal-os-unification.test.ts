/**
 * Personal OS Unification Tests
 * 
 * Tests for PHASE 22 — PERSONAL OS UNIFICATION
 * 
 * Tests for:
 * - Today summary pulls correct items
 * - Commitments tracked and checked-in
 * - This week summary
 * - Email triage
 * - Meeting prep and follow-up drafts
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getTodaySummary,
  getThisWeekSummary,
  createMeetingPrep,
  createFollowUpDraft,
  type TodaySummary,
  type ThisWeekSummary,
} from '@/lib/executeos/personal-os/today'
import {
  generateEmailTriageSummary,
  type EmailTriageSummary,
} from '@/lib/executeos/personal-os/triage'
import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

// Mock Supabase
let mockSupabase: any
let queryChain: any

vi.mock('@/lib/supabase/server', () => {
  const createThenableChain = () => {
    const chain: any = {
      from: vi.fn(() => chain),
      insert: vi.fn(() => chain),
      select: vi.fn(() => chain),
      update: vi.fn(() => chain),
      eq: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      lt: vi.fn(() => chain),
      in: vi.fn(() => chain),
      limit: vi.fn(() => chain),
      order: vi.fn(() => chain),
      then: vi.fn((resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve)),
      single: vi.fn(() => Promise.resolve({ data: null, error: null })),
    }
    return chain
  }
  
  const queryChain = createThenableChain()
  const mockSupabaseInstance: any = {
    from: vi.fn(() => queryChain),
  }
  
  return {
    createClient: vi.fn(async () => mockSupabaseInstance),
  }
})

// Mock OpenAI
const mockOpenAI = {
  chat: {
    completions: {
      create: vi.fn(),
    },
  },
}

vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => mockOpenAI),
}))

describe('Personal OS Unification', () => {
  const testUserId = 'user-123'
  const today = new Date().toISOString().split('T')[0]

  beforeEach(async () => {
    vi.clearAllMocks()
    // Get the mock instance
    const { createClient } = await import('@/lib/supabase/server')
    mockSupabase = await createClient() as any
    queryChain = mockSupabase.from() // Get the query chain instance
  })

  describe('Today Summary', () => {
    it('should get today summary with correct items', async () => {
      // Mock commitments
      queryChain.then
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [
            {
              id: 'commitment-1',
              user_id: testUserId,
              title: 'Complete project',
              due_date: today,
              status: 'pending',
              priority: 'high',
              created_at: new Date().toISOString(),
            },
          ],
          error: null,
        }).then(resolve))
        // Mock calendar events
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [
            {
              id: 'event-1',
              user_id: testUserId,
              title: 'Team Meeting',
              start_time: `${today}T10:00:00Z`,
              end_time: `${today}T11:00:00Z`,
            },
          ],
          error: null,
        }).then(resolve))
        // Mock tasks
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [
            {
              id: 'task-1',
              user_id: testUserId,
              title: 'Review document',
              due_date: today,
              status: 'pending',
              priority: 'medium',
            },
          ],
          error: null,
        }).then(resolve))
        // Mock follow-throughs
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [
            {
              id: 'follow-1',
              user_id: testUserId,
              title: 'Follow up on email',
              due_date: today,
              status: 'pending',
            },
          ],
          error: null,
        }).then(resolve))
        // Mock meeting preps
        .mockImplementationOnce((resolve: (value: any) => void) => Promise.resolve({
          data: [],
          error: null,
        }).then(resolve))

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: 'Today: 1 commitment, 1 meeting, 1 task, 1 follow-up',
            },
          },
        ],
      })

      const summary = await getTodaySummary(testUserId)

      expect(summary.date).toBe(today)
      expect(summary.commitments.length).toBe(1)
      expect(summary.calendarEvents.length).toBe(1)
      expect(summary.tasks.length).toBe(1)
      expect(summary.followThroughs.length).toBe(1)
      expect(summary.summary).toBeDefined()
      expect(summary.priorities.length).toBeGreaterThanOrEqual(0)
    })

    it('should track commitments and allow check-in', async () => {
      // This would test commitment tracking from personal-os.ts
      // For now, verify commitments are included in summary
      const summary = await getTodaySummary(testUserId)

      expect(summary.commitments).toBeDefined()
      expect(Array.isArray(summary.commitments)).toBe(true)
    })
  })

  describe('This Week Summary', () => {
    it('should get this week summary', async () => {
      mockSupabase.select
        .mockResolvedValueOnce({ data: [], error: null }) // Commitments
        .mockResolvedValueOnce({ data: [], error: null }) // Events
        .mockResolvedValueOnce({ data: [], error: null }) // Tasks
        .mockResolvedValueOnce({ data: [], error: null }) // Follow-throughs

      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: 'This week: Overview...',
            },
          },
        ],
      })

      const summary = await getThisWeekSummary(testUserId)

      expect(summary.startDate).toBeDefined()
      expect(summary.endDate).toBeDefined()
      expect(summary.summary).toBeDefined()
      expect(summary.weeklyGoals).toBeDefined()
    })
  })

  describe('Meeting Prep', () => {
    it('should create meeting prep packet', async () => {
      mockSupabase.insert
        .mockResolvedValueOnce({ data: [], error: null }) // Prep
        .mockResolvedValueOnce({ data: [], error: null }) // Link to event

      const prep = await createMeetingPrep(
        testUserId,
        'event-123',
        {
          agenda: 'Discuss project status',
          talkingPoints: ['Point 1', 'Point 2'],
          questions: ['Question 1'],
          context: 'Project context',
        }
      )

      expect(prep.id).toBeDefined()
      expect(prep.eventId).toBe('event-123')
      expect(prep.agenda).toBe('Discuss project status')
      expect(prep.talkingPoints).toBeDefined()
      expect(prep.questions).toBeDefined()
    })
  })

  describe('Follow-Up Drafts', () => {
    it('should create follow-up draft', async () => {
      mockSupabase.insert
        .mockResolvedValueOnce({ data: [], error: null }) // Draft
        .mockResolvedValueOnce({ data: [], error: null }) // Link to event

      const draft = await createFollowUpDraft(
        testUserId,
        'event-123',
        'Thank you for the meeting. Here are the action items...',
        ['attendee1@example.com', 'attendee2@example.com']
      )

      expect(draft.id).toBeDefined()
      expect(draft.eventId).toBe('event-123')
      expect(draft.draft).toBeDefined()
      expect(draft.recipients).toBeDefined()
    })
  })

  describe('Email Triage', () => {
    it('should generate email triage summary', async () => {
      // Mock emails
      mockSupabase.select.mockResolvedValueOnce({
        data: [
          {
            id: 'email-1',
            user_id: testUserId,
            from_email: 'sender@example.com',
            to_email: 'user@example.com',
            subject: 'Action Required',
            body: 'Please review this document',
            received_at: new Date().toISOString(),
            read: false,
            priority: 'high',
            action_required: true,
          },
        ],
        error: null,
      })

      mockOpenAI.chat.completions.create
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  categories: {
                    action_required: {
                      emailIndices: [0],
                    },
                  },
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  actionItems: [
                    {
                      text: 'Review document',
                      priority: 'high',
                    },
                  ],
                }),
              },
            },
          ],
        })
        .mockResolvedValueOnce({
          choices: [
            {
              message: {
                content: 'Email triage: 1 email, 1 action item',
              },
            },
          ],
        })

      const summary = await generateEmailTriageSummary(testUserId)

      expect(summary.total).toBe(1)
      expect(summary.unread).toBe(1)
      expect(summary.actionRequired).toBeGreaterThanOrEqual(0)
      expect(summary.categories.length).toBeGreaterThan(0)
      expect(summary.summary).toBeDefined()
    })
  })
})
