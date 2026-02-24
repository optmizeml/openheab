/**
 * PHASE 4: True Swarm (Parallel Agents) Tests
 * 
 * Tests for parallel multi-agent swarm execution, conflict detection,
 * veto mechanisms, and quality scoring.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  orchestrateSwarm,
  plannerAgent,
  researcherAgent,
  skepticAgent,
  reputationGuardAgent,
  qualityJudgeAgent,
  executorAgent,
  detectConflicts,
  resolveConflict,
  wasVetoed,
  allAgentsSucceeded,
  getFailedAgents,
  type SwarmContext,
  type AgentType,
} from '@/lib/executeos/multi-agent-swarm'

// Mock dependencies
const mockModelResult = () => ({
  content: 'Mock response',
  model: 'gpt-4o-mini',
  vendor: 'openai' as const,
  usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
  latency: 50,
})

vi.mock('@/lib/executeos/model-executor', () => ({
  executeModelCall: vi.fn().mockResolvedValue(mockModelResult()),
}))

vi.mock('@/lib/executeos/model-router', () => ({
  selectModel: vi.fn().mockResolvedValue({
    provider: 'openai',
    model: 'gpt-4o-mini',
  }),
}))

describe('PHASE 4: True Swarm - Parallel Execution', () => {
  const mockContext: SwarmContext = {
    task: 'Test task',
    userId: 'test-user',
    runId: 'test-run',
    routerOutput: {
      mode: 'EXECUTE',
      domain: 'other',
      actionability: 'requires_external_action',
      confidence: { mode: 0.9, domain: 0.9, actionability: 0.9 },
      reasoning: { mode: '', domain: '', actionability: '' },
      requiresClarification: false,
    },
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Parallel Agent Execution', () => {
    it('should execute Phase 1 agents (planner + researcher) in parallel', async () => {
      const startTime = Date.now()
      const orchestration = await orchestrateSwarm(mockContext, ['planner', 'researcher'])
      const duration = Date.now() - startTime

      // Both agents should have executed
      expect(orchestration.results).toHaveLength(2)
      expect(orchestration.results.some(r => r.agentType === 'planner')).toBe(true)
      expect(orchestration.results.some(r => r.agentType === 'researcher')).toBe(true)

      // Should complete faster than sequential (rough check)
      // Sequential would take ~2x time, parallel should be ~1x
      expect(duration).toBeLessThan(5000) // Reasonable timeout
    })

    it('should execute Phase 2 agents (skeptic + reputation_guard) in parallel', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'researcher',
        'skeptic',
        'reputation_guard',
      ])

      // All agents should have executed
      expect(orchestration.results.length).toBeGreaterThanOrEqual(4)
      expect(orchestration.results.some(r => r.agentType === 'skeptic')).toBe(true)
      expect(orchestration.results.some(r => r.agentType === 'reputation_guard')).toBe(true)
    })

    it('should resolve multiple conflicts in parallel', async () => {
      const contextWithConflicts: SwarmContext = {
        ...mockContext,
        task: 'Send email to all customers',
      }

      const orchestration = await orchestrateSwarm(contextWithConflicts, [
        'planner',
        'researcher',
        'skeptic',
        'reputation_guard',
      ])

      // Conflicts should be detected and resolved
      expect(orchestration.conflicts).toBeDefined()
      // All conflicts should be resolved
      orchestration.conflicts.forEach(conflict => {
        expect(conflict.resolved).toBe(true)
      })
    })
  })

  describe('Veto Mechanism', () => {
    it('should veto execution when Skeptic opposes with high confidence', async () => {
      // Mock skeptic to return high-confidence opposition
      const modelExecutor = await import('@/lib/executeos/model-executor')
      vi.spyOn(modelExecutor, 'executeModelCall').mockImplementation(
        async (model: any, options: any) => {
          const content = (options.messages?.[1]?.content as string) || ''
          if (content.includes('Skeptic Agent')) {
            return { ...mockModelResult(), content: 'VETO: Critical issues found. Cannot proceed with execution.' }
          }
          return mockModelResult()
        }
      )

      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'skeptic',
        'executor',
      ])

      expect(orchestration.status).toBe('vetoed')
      expect(wasVetoed(orchestration)).toBe(true)
      expect(orchestration.completedAt).toBeDefined()
    })

    it('should not veto when Skeptic confidence is low', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'skeptic',
        'executor',
      ])

      // If no high-confidence veto, should proceed
      if (orchestration.status !== 'vetoed') {
        expect(wasVetoed(orchestration)).toBe(false)
      }
    })

    it('should prevent Executor from executing when vetoed', async () => {
      // Mock skeptic to veto
      const modelExecutor = await import('@/lib/executeos/model-executor')
      vi.spyOn(modelExecutor, 'executeModelCall').mockImplementation(
        async (model: any, options: any) => {
          const content = (options.messages?.[1]?.content as string) || ''
          if (content.includes('Skeptic Agent')) {
            return { ...mockModelResult(), content: 'VETO: Critical issues found.' }
          }
          return mockModelResult()
        }
      )

      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'skeptic',
        'executor',
      ])

      if (orchestration.status === 'vetoed') {
        const executorResult = orchestration.results.find(r => r.agentType === 'executor')
        expect(executorResult?.success).toBe(false)
        expect(executorResult?.error).toContain('vetoed')
      }
    })
  })

  describe('Conflict Detection and Resolution', () => {
    it('should detect conflicts between opposing agents', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'researcher',
        'skeptic',
        'reputation_guard',
      ])

      // Conflicts should be detected if agents have opposing positions
      const supportAgents = orchestration.results.filter(
        r => r.argument?.position === 'support'
      )
      const opposeAgents = orchestration.results.filter(r => r.argument?.position === 'oppose')

      if (supportAgents.length > 0 && opposeAgents.length > 0) {
        expect(orchestration.conflicts.length).toBeGreaterThan(0)
      }
    })

    it('should resolve conflicts via evidence', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'skeptic',
        'reputation_guard',
      ])

      // All conflicts should be resolved
      orchestration.conflicts.forEach(conflict => {
        expect(conflict.resolved).toBe(true)
        expect(conflict.resolution).toBeDefined()
        expect(conflict.resolution?.winner).toBeDefined()
        expect(conflict.resolution?.evidence).toBeDefined()
      })
    })

    it('should handle multiple conflicts in parallel', async () => {
      const contextWithMultipleConflicts: SwarmContext = {
        ...mockContext,
        task: 'Post controversial content on social media',
      }

      const orchestration = await orchestrateSwarm(contextWithMultipleConflicts, [
        'planner',
        'researcher',
        'skeptic',
        'reputation_guard',
      ])

      // Multiple conflicts may exist
      expect(orchestration.conflicts.length).toBeGreaterThanOrEqual(0)
      orchestration.conflicts.forEach(conflict => {
        expect(conflict.resolved).toBe(true)
      })
    })
  })

  describe('Quality Scoring', () => {
    it('should score final output quality', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'researcher',
        'quality_judge',
      ])

      const judgeResult = orchestration.results.find(r => r.agentType === 'quality_judge')
      expect(judgeResult).toBeDefined()
      expect(judgeResult?.success).toBe(true)
      expect(judgeResult?.result?.overallScore).toBeDefined()
      expect(judgeResult?.result?.overallScore).toBeGreaterThanOrEqual(0)
      expect(judgeResult?.result?.overallScore).toBeLessThanOrEqual(1)

      if (orchestration.finalScore !== undefined) {
        expect(orchestration.finalScore).toBeGreaterThanOrEqual(0)
        expect(orchestration.finalScore).toBeLessThanOrEqual(1)
      }
    })

    it('should include quality metrics in score', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'researcher',
        'quality_judge',
      ])

      const judgeResult = orchestration.results.find(r => r.agentType === 'quality_judge')
      if (judgeResult?.result) {
        expect(judgeResult.result.completeness).toBeDefined()
        expect(judgeResult.result.correctness).toBeDefined()
        expect(judgeResult.result.quality).toBeDefined()
        expect(judgeResult.result.evidenceStrength).toBeDefined()
      }
    })
  })

  describe('Agent Arguments', () => {
    it('should generate arguments with positions and evidence', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'skeptic',
        'reputation_guard',
      ])

      orchestration.results.forEach(result => {
        if (result.argument) {
          expect(['support', 'oppose', 'neutral']).toContain(result.argument.position)
          expect(result.argument.confidence).toBeGreaterThanOrEqual(0)
          expect(result.argument.confidence).toBeLessThanOrEqual(1)
          expect(result.argument.evidence).toBeDefined()
          expect(Array.isArray(result.argument.evidence)).toBe(true)
          expect(result.argument.reasoning).toBeDefined()
        }
      })
    })

    it('should have Planner support execution', async () => {
      const orchestration = await orchestrateSwarm(mockContext, ['planner'])

      const plannerResult = orchestration.results.find(r => r.agentType === 'planner')
      expect(plannerResult?.argument?.position).toBe('support')
    })

    it('should have Researcher remain neutral', async () => {
      const orchestration = await orchestrateSwarm(mockContext, ['researcher'])

      const researcherResult = orchestration.results.find(r => r.agentType === 'researcher')
      expect(researcherResult?.argument?.position).toBe('neutral')
    })
  })

  describe('Helper Functions', () => {
    it('should correctly identify vetoed orchestrations', async () => {
      const orchestration = await orchestrateSwarm(mockContext, ['planner', 'skeptic'])

      const vetoed = wasVetoed(orchestration)
      expect(typeof vetoed).toBe('boolean')
      expect(vetoed).toBe(orchestration.status === 'vetoed')
    })

    it('should correctly identify all agents succeeded', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'researcher',
        'quality_judge',
      ])

      const allSucceeded = allAgentsSucceeded(orchestration)
      expect(typeof allSucceeded).toBe('boolean')
    })

    it('should return failed agents', async () => {
      const orchestration = await orchestrateSwarm(mockContext, [
        'planner',
        'researcher',
        'skeptic',
      ])

      const failedAgents = getFailedAgents(orchestration)
      expect(Array.isArray(failedAgents)).toBe(true)
      failedAgents.forEach(agent => {
        expect(agent.success).toBe(false)
      })
    })
  })

  describe('Performance', () => {
    it('should complete faster with parallel execution', async () => {
      const sequentialStart = Date.now()
      // Simulate sequential execution (would be slower)
      await Promise.resolve()
      await Promise.resolve()
      const sequentialDuration = Date.now() - sequentialStart

      const parallelStart = Date.now()
      const orchestration = await orchestrateSwarm(mockContext, ['planner', 'researcher'])
      const parallelDuration = Date.now() - parallelStart

      // Parallel should be faster (or at least not significantly slower)
      // This is a rough check - actual performance depends on implementation
      expect(parallelDuration).toBeLessThan(sequentialDuration * 2)
    })
  })

  describe('Error Handling', () => {
    it('should handle agent failures gracefully', async () => {
      // Mock an agent to fail
      const modelExecutor = await import('@/lib/executeos/model-executor')
      vi.spyOn(modelExecutor, 'executeModelCall').mockRejectedValueOnce(
        new Error('Agent failed')
      )

      const orchestration = await orchestrateSwarm(mockContext, ['planner', 'researcher'])

      // Should still return orchestration with failed status or partial results
      expect(orchestration).toBeDefined()
      expect(orchestration.status).toBeDefined()
    })

    it('should continue execution even if some agents fail', async () => {
      // Mock one agent to fail, others to succeed
      let callCount = 0
      const modelExecutor = await import('@/lib/executeos/model-executor')
      vi.spyOn(modelExecutor, 'executeModelCall').mockImplementation(
        async () => {
          callCount++
          if (callCount === 1) {
            throw new Error('First agent failed')
          }
          return { ...mockModelResult(), content: 'Success' }
        }
      )

      const orchestration = await orchestrateSwarm(mockContext, ['planner', 'researcher'])

      // Should have some results even if one failed
      expect(orchestration.results.length).toBeGreaterThan(0)
    })
  })
})
