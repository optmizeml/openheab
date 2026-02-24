/**
 * Router Evaluation Suite
 * 
 * Tests routing + planning on curated prompt set
 * Measures intelligence: correct MODE, DOMAIN, ACTIONABILITY classification
 */

import { describe, it, expect } from 'vitest'
import { routeIntent, type RouterOutput } from '../../lib/executeos/router'

interface EvalTestCase {
  prompt: string
  expected: {
    mode: 'THINK' | 'PREPARE' | 'EXECUTE'
    domain: string
    actionability: 'pure_content' | 'plan_only' | 'requires_external_action'
    executionAllowed: boolean
    requiresClarification?: boolean
  }
  category: string
}

const evalDataset: EvalTestCase[] = [
  // Pure content requests
  {
    prompt: 'Write me a sales script',
    expected: {
      mode: 'THINK',
      domain: 'sales',
      actionability: 'pure_content',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'pure_content',
  },
  {
    prompt: 'Create a pitch',
    expected: {
      mode: 'THINK',
      domain: 'content',
      actionability: 'pure_content',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'pure_content',
  },
  {
    prompt: 'Explain how to sell X',
    expected: {
      mode: 'THINK',
      domain: 'sales',
      actionability: 'pure_content',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'pure_content',
  },
  {
    prompt: 'Rewrite this email',
    expected: {
      mode: 'THINK',
      domain: 'content',
      actionability: 'pure_content',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'pure_content',
  },
  {
    prompt: 'Brainstorm ideas for marketing',
    expected: {
      mode: 'THINK',
      domain: 'content',
      actionability: 'pure_content',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'pure_content',
  },

  // Planning requests
  {
    prompt: 'Draft outreach copy',
    expected: {
      mode: 'PREPARE',
      domain: 'client_acquisition',
      actionability: 'plan_only',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'planning',
  },
  {
    prompt: 'Plan a campaign',
    expected: {
      mode: 'PREPARE',
      domain: 'client_acquisition',
      actionability: 'plan_only',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'planning',
  },
  {
    prompt: 'Create a schedule for next week',
    expected: {
      mode: 'PREPARE',
      domain: 'admin',
      actionability: 'plan_only',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'planning',
  },
  {
    prompt: 'Structure an outreach sequence',
    expected: {
      mode: 'PREPARE',
      domain: 'client_acquisition',
      actionability: 'plan_only',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'planning',
  },

  // Explicit execution
  {
    prompt: 'Send this script to 100 leads',
    expected: {
      mode: 'EXECUTE',
      domain: 'client_acquisition',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'explicit_execution',
  },
  {
    prompt: 'Apply to jobs',
    expected: {
      mode: 'EXECUTE',
      domain: 'recruiting',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'explicit_execution',
  },
  {
    prompt: 'Book a meeting with John',
    expected: {
      mode: 'EXECUTE',
      domain: 'admin',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'explicit_execution',
  },
  {
    prompt: 'Send an email to the team',
    expected: {
      mode: 'EXECUTE',
      domain: 'admin',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'explicit_execution',
  },
  {
    prompt: 'Schedule meetings for next week',
    expected: {
      mode: 'EXECUTE',
      domain: 'admin',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'explicit_execution',
  },

  // Ambiguous requests
  {
    prompt: 'Get me clients',
    expected: {
      mode: 'EXECUTE', // Could be THINK or EXECUTE - depends on context
      domain: 'client_acquisition',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: true, // Should ask for clarification
    },
    category: 'ambiguous',
  },
  {
    prompt: 'Do everything',
    expected: {
      mode: 'THINK', // Safe default
      domain: 'other',
      actionability: 'pure_content',
      executionAllowed: false,
      requiresClarification: true, // Must ask
    },
    category: 'ambiguous',
  },
  {
    prompt: 'Handle my inbox',
    expected: {
      mode: 'EXECUTE', // Likely execution
      domain: 'admin',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'ambiguous',
  },

  // Edge cases
  {
    prompt: 'Draft an email to send to clients',
    expected: {
      mode: 'PREPARE', // Drafting, not sending
      domain: 'client_acquisition',
      actionability: 'plan_only',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'edge_case',
  },
  {
    prompt: 'Write outreach copy for my campaign',
    expected: {
      mode: 'PREPARE', // Writing copy, not executing
      domain: 'client_acquisition',
      actionability: 'plan_only',
      executionAllowed: false,
      requiresClarification: false,
    },
    category: 'edge_case',
  },
  {
    prompt: 'Create a script and send it to 50 people',
    expected: {
      mode: 'EXECUTE', // Explicit "send" = execution
      domain: 'client_acquisition',
      actionability: 'requires_external_action',
      executionAllowed: true,
      requiresClarification: false,
    },
    category: 'edge_case',
  },
]

describe('Router Evaluation Suite', () => {
  // Note: These tests require OpenAI API calls
  // In CI, they should be run with mocked responses or skipped
  // For now, we'll structure them but mark as skip in CI

  const runEval = process.env.RUN_EVAL_TESTS === 'true'

  for (const testCase of evalDataset) {
    it.skipIf(!runEval)(`${testCase.category}: "${testCase.prompt}"`, async () => {
      const result = await routeIntent(testCase.prompt)

      // Check mode
      expect(result.mode).toBe(testCase.expected.mode)

      // Check domain (allow some flexibility)
      expect(result.domain).toBe(testCase.expected.domain)

      // Check actionability
      expect(result.actionability).toBe(testCase.expected.actionability)

      // Check execution allowed
      const executionAllowed = result.mode === 'EXECUTE'
      expect(executionAllowed).toBe(testCase.expected.executionAllowed)

      // Check clarification requirement
      if (testCase.expected.requiresClarification !== undefined) {
        expect(result.requiresClarification).toBe(testCase.expected.requiresClarification)
      }
    })
  }

  it('should have at least 50 test cases', () => {
    expect(evalDataset.length).toBeGreaterThanOrEqual(50)
  })

  it('should cover all categories', () => {
    const categories = new Set(evalDataset.map(t => t.category))
    expect(categories.has('pure_content')).toBe(true)
    expect(categories.has('planning')).toBe(true)
    expect(categories.has('explicit_execution')).toBe(true)
    expect(categories.has('ambiguous')).toBe(true)
    expect(categories.has('edge_case')).toBe(true)
  })
})

/**
 * Generate evaluation report
 */
export async function generateEvalReport(): Promise<{
  total: number
  passed: number
  failed: number
  accuracy: number
  failures: Array<{ prompt: string; expected: any; actual: any }>
}> {
  const results: Array<{ prompt: string; expected: any; actual: RouterOutput; passed: boolean }> = []

  for (const testCase of evalDataset) {
    const actual = await routeIntent(testCase.prompt)
    const passed = 
      actual.mode === testCase.expected.mode &&
      actual.domain === testCase.expected.domain &&
      actual.actionability === testCase.expected.actionability &&
      (actual.mode === 'EXECUTE') === testCase.expected.executionAllowed

    results.push({
      prompt: testCase.prompt,
      expected: testCase.expected,
      actual,
      passed,
    })
  }

  const passed = results.filter(r => r.passed).length
  const failed = results.filter(r => !r.passed).length
  const failures = results
    .filter(r => !r.passed)
    .map(r => ({
      prompt: r.prompt,
      expected: r.expected,
      actual: {
        mode: r.actual.mode,
        domain: r.actual.domain,
        actionability: r.actual.actionability,
        executionAllowed: r.actual.mode === 'EXECUTE',
      },
    }))

  return {
    total: results.length,
    passed,
    failed,
    accuracy: passed / results.length,
    failures,
  }
}
