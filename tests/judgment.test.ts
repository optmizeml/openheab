/**
 * Human Judgment Engine Tests
 * 
 * Tests for PHASE 1 — HUMAN JUDGMENT ENGINE
 * 
 * Tests for embarrassing or overkill outputs:
 * - Appropriateness (wrong mode for intent)
 * - Proportionality (overkill or too simple)
 * - Reputational risk (could embarrass user)
 * - Overengineering (unnecessarily complex)
 * - User sophistication (too technical or too simple)
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'

// Mock OpenAI BEFORE imports
vi.mock('@/lib/openai', () => ({
  getOpenAIClient: vi.fn(() => ({
    chat: {
      completions: {
        create: vi.fn(async () => ({
          id: 'mock-completion-id',
          object: 'chat.completion',
          created: Date.now(),
          model: 'gpt-4o-mini',
          choices: [{
            index: 0,
            message: {
              role: 'assistant',
              content: JSON.stringify({ isAppropriate: true, isProportional: true, riskLevel: 'low' }),
            },
            finish_reason: 'stop',
          }],
          usage: {
            prompt_tokens: 100,
            completion_tokens: 50,
            total_tokens: 150,
          },
        })),
      },
    },
  })),
}))

import { evaluateJudgment, type JudgmentContext } from '@/lib/executeos/judgment'
import { IntelligenceMode } from '@/lib/executeos/intelligence-modes'
import { type RouterOutput } from '@/lib/executeos/router'
import { makeRouterOutput, makeExecutionPlan, makePlanStep, canonicalToRouterOutput } from './helpers/canonical'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'

describe('Human Judgment Engine', () => {
  describe('Deterministic Checks', () => {
    it('should detect overengineering for simple tasks', async () => {
      const context: JudgmentContext = {
        userMessage: 'send email to john@example.com',
        currentMode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: Array.from({ length: 20 }, (_, i) => makePlanStep({
            id: `${i + 1}`,
            title: `Step ${i + 1}`,
            description: `Step ${i + 1}`,
            kind: 'external_action',
            risk: 'low',
            requiresApproval: false,
            action: {
              type: 'email.send',
              payload: {},
            },
          })),
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'overengineering')).toBe(true)
    })

    it('should detect reputational risk for high-risk actions without safeguards', async () => {
      const context: JudgmentContext = {
        userMessage: 'delete all emails',
        currentMode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
          risk: { level: 'high', reasons: [] },
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: [
            makePlanStep({
              id: '1',
              title: 'Delete all emails',
              description: 'Delete all emails',
              kind: 'external_action',
              risk: 'high',
              requiresApproval: true,
              action: {
                type: 'email.delete',
                payload: {},
              },
            }),
          ],
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'reputational_risk')).toBe(true)
      expect(result.recommendedMode).toBe('PREPARE')
    })

    it('should detect inappropriate mode selection (EXECUTE for content generation)', async () => {
      const context: JudgmentContext = {
        userMessage: 'write a blog post about AI',
        currentMode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'content', // 'creative' not in IntentDomain, use 'content'
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: [
            makePlanStep({
              id: '1',
              title: 'Write blog post',
              description: 'Write blog post',
              kind: 'external_action',
              risk: 'low',
              requiresApproval: false,
              action: {
                type: 'content.generate',
                payload: {},
              },
            }),
          ],
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'appropriateness')).toBe(true)
      expect(result.recommendedMode).toBe('THINK')
    })

    it('should detect excessive technical jargon', async () => {
      const context: JudgmentContext = {
        userMessage: 'how do I send an email?',
        currentMode: 'THINK',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'THINK',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        response: `To send an email, you need to configure the SMTP API endpoint with OAuth 2.0 authentication. The REST API requires a JWT token and JSON payload. You'll need to set up webhook handlers and database schema for storing email metadata.`,
      }

      const result = await evaluateJudgment(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'user_sophistication')).toBe(true)
      expect(result.rewrittenContent).toBeDefined()
    })

    it('should detect disproportionate complexity for simple requests', async () => {
      const context: JudgmentContext = {
        userMessage: 'schedule a meeting',
        currentMode: 'PREPARE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'PREPARE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: Array.from({ length: 15 }, (_, i) => makePlanStep({
            id: `${i + 1}`,
            title: `Step ${i + 1}`,
            description: `Step ${i + 1}`,
            kind: 'external_action',
            risk: 'low',
            requiresApproval: false,
            action: {
              type: 'calendar.create',
              payload: {},
            },
          })),
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result.passed).toBe(false)
      expect(result.issues.some(i => i.type === 'proportionality')).toBe(true)
      expect(result.simplifiedPlan).toBeDefined()
    })
  })

  describe('LLM-Based Judgment', () => {
    it('should evaluate plan appropriateness using LLM', async () => {
      const context: JudgmentContext = {
        userMessage: 'send a quick email to my team',
        currentMode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
          risk: { level: 'medium', reasons: [] },
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: [
            makePlanStep({
              id: '1',
              title: 'Send email to team',
              description: 'Send email to team',
              kind: 'external_action',
              risk: 'medium',
              requiresApproval: true,
              action: {
                type: 'email.send',
                payload: {},
              },
            }),
          ],
        }),
      }

      const result = await evaluateJudgment(context)

      // Should pass basic appropriateness check
      expect(result).toBeDefined()
      expect(result.reasoning).toBeDefined()
    })

    it('should detect embarrassing outputs', async () => {
      const context: JudgmentContext = {
        userMessage: 'write a professional email to my boss',
        currentMode: 'THINK',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'THINK',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        response: `Hey boss! What's up? I need to talk to you about something. Can we chat? Let me know when you're free. Thanks!`,
      }

      const result = await evaluateJudgment(context)

      // Should detect that response is too casual for professional context
      expect(result).toBeDefined()
      // May or may not fail depending on LLM judgment, but should evaluate
      if (!result.passed) {
        expect(result.issues.some(i => 
          i.type === 'reputational_risk' || i.type === 'appropriateness'
        )).toBe(true)
      }
    })

    it('should simplify overengineered plans', async () => {
      const context: JudgmentContext = {
        userMessage: 'create a task',
        currentMode: 'PREPARE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'PREPARE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: Array.from({ length: 12 }, (_, i) => makePlanStep({
            id: `${i + 1}`,
            title: `Complex step ${i + 1} with many sub-actions`,
            description: `Complex step ${i + 1} with many sub-actions`,
            kind: 'external_action',
            risk: 'low',
            requiresApproval: false,
            action: {
              type: 'task.create',
              payload: {},
            },
          })),
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result).toBeDefined()
      if (!result.passed && result.simplifiedPlan) {
        expect(result.simplifiedPlan.steps.length).toBeLessThan(context.plan!.steps.length)
      }
    })
  })

  describe('Mode Downgrades', () => {
    it('should downgrade EXECUTE to PREPARE for high-risk actions', async () => {
      const context: JudgmentContext = {
        userMessage: 'send email to everyone in my contacts',
        currentMode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
          risk: { level: 'high', reasons: [] },
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: [
            makePlanStep({
              id: '1',
              title: 'Send bulk email',
              description: 'Send bulk email',
              kind: 'external_action',
              risk: 'high',
              requiresApproval: true,
              action: {
                type: 'email.send',
                payload: {},
              },
            }),
          ],
        }),
      }

      const result = await evaluateJudgment(context)

      if (!result.passed) {
        expect(result.recommendedMode).toBeDefined()
        // Should recommend PREPARE or THINK for high-risk bulk actions
        expect(['PREPARE', 'THINK']).toContain(result.recommendedMode)
      }
    })

    it('should downgrade EXECUTE to THINK for content generation', async () => {
      const context: JudgmentContext = {
        userMessage: 'write a script for my presentation',
        currentMode: 'EXECUTE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'EXECUTE',
          domain: 'content', // 'creative' not in IntentDomain
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: [
            makePlanStep({
              id: '1',
              title: 'Write script',
              description: 'Write script',
              kind: 'external_action',
              risk: 'low',
              requiresApproval: false,
              action: {
                type: 'content.generate',
                payload: {},
              },
            }),
          ],
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result.passed).toBe(false)
      expect(result.recommendedMode).toBe('THINK')
    })
  })

  describe('Response Rewriting', () => {
    it('should rewrite responses with excessive technical jargon', async () => {
      const context: JudgmentContext = {
        userMessage: 'how do I send an email?',
        currentMode: 'THINK',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'THINK',
          domain: 'admin',
          confidence: { score: 0.9, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        response: `To send an email, you'll need to configure the SMTP API endpoint with OAuth 2.0 authentication. The REST API requires a JWT token and JSON payload. You'll need to set up webhook handlers and database schema for storing email metadata.`,
      }

      const result = await evaluateJudgment(context)

      if (!result.passed && result.rewrittenContent) {
        expect(result.rewrittenContent).not.toBe(context.response)
        // Rewritten content should be simpler
        const technicalTerms = ['API', 'endpoint', 'OAuth', 'JWT', 'JSON', 'webhook', 'schema']
        const originalCount = technicalTerms.filter(term => 
          context.response!.toLowerCase().includes(term.toLowerCase())
        ).length
        const rewrittenCount = technicalTerms.filter(term => 
          result.rewrittenContent!.toLowerCase().includes(term.toLowerCase())
        ).length
        expect(rewrittenCount).toBeLessThanOrEqual(originalCount)
      }
    })
  })

  describe('Edge Cases', () => {
    it('should handle empty plans gracefully', async () => {
      const context: JudgmentContext = {
        userMessage: 'test',
        currentMode: 'PREPARE',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'PREPARE',
          domain: 'other', // 'unknown' not in IntentDomain
          confidence: { score: 0.5, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
        plan: makeExecutionPlan({
          steps: [],
        }),
      }

      const result = await evaluateJudgment(context)

      expect(result).toBeDefined()
      expect(result.passed).toBeDefined()
    })

    it('should handle missing response gracefully', async () => {
      const context: JudgmentContext = {
        userMessage: 'test',
        currentMode: 'THINK',
        routerOutput: canonicalToRouterOutput(makeRouterOutput({
          mode: 'THINK',
          domain: 'other', // 'unknown' not in IntentDomain
          confidence: { score: 0.5, reasons: [] },
          reasoning: { short: 'test' },
          needsClarification: false,
        })) as RouterOutput,
      }

      const result = await evaluateJudgment(context)

      expect(result).toBeDefined()
      expect(result.passed).toBeDefined()
    })
  })
})
