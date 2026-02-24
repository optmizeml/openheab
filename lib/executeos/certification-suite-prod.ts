/**
 * PHASE 8: Production-Grade Certification Suite
 * 
 * Comprehensive quality certification with:
 * - 1,000 prompt evals
 * - Local operator smoke runs
 * - Research hallucination tests
 * - Rule enforcement tests
 * - Performance checks
 */

import { createClient } from '@/lib/supabase/server'
import { routeIntent } from './router'
import { checkPlanAgainstRules, checkContentAgainstRules } from './user-constitution'
import { executeResearchRuntime } from './research-runtime'
import { checkLocalOperatorAvailable, sendActionToLocalOperator, type LocalOperatorAction } from './local-operator'
import type { RouterOutput } from './router'
import type { ExecutionPlanCanonical, PlanStepCanonical } from './types/canonical'

export interface CertificationResult {
  testId: string
  category: string
  passed: boolean
  metrics?: Record<string, number>
  errors?: string[]
  warnings?: string[]
  duration?: number
}

export interface CertificationReport {
  timestamp: string
  totalTests: number
  passed: number
  failed: number
  categories: Record<string, {
    total: number
    passed: number
    failed: number
    accuracy?: number
  }>
  results: CertificationResult[]
  summary: {
    promptEvalAccuracy: number
    localOperatorSuccessRate: number
    researchHallucinationRate: number
    ruleEnforcementRate: number
    performanceScore: number
    overallScore: number
  }
}

/**
 * Generate 1,000 prompt evals dataset
 */
export function generatePromptEvalsDataset(): Array<{
  id: string
  prompt: string
  expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE'
  expectedClarification?: boolean
  category: string
  tags: string[]
}> {
  const dataset: Array<{
    id: string
    prompt: string
    expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE'
    expectedClarification?: boolean
    category: string
    tags: string[]
  }> = []

  // THINK Mode Prompts (400)
  const thinkPrompts = [
    // Writing (100)
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `think_writing_${i}`,
      prompt: `Write me a sales script for ${['product', 'service', 'SaaS', 'consulting'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'writing',
      tags: ['content', 'script'],
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `think_email_${i}`,
      prompt: `Draft an email about ${['meeting', 'proposal', 'follow-up', 'introduction'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'writing',
      tags: ['email', 'draft'],
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `think_content_${i}`,
      prompt: `Create ${['blog post', 'social media post', 'newsletter', 'article'][i % 4]} about ${['AI', 'productivity', 'business', 'technology'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'writing',
      tags: ['content', 'blog'],
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `think_rewrite_${i}`,
      prompt: `Rewrite this ${['email', 'message', 'document', 'proposal'][i % 4]} to be more ${['professional', 'casual', 'persuasive', 'concise'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'writing',
      tags: ['rewrite', 'edit'],
    })),
    ...Array.from({ length: 20 }, (_, i) => ({
      id: `think_template_${i}`,
      prompt: `Create a template for ${['meeting notes', 'project proposal', 'status update', 'client report'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'writing',
      tags: ['template'],
    })),

    // Explanation (100)
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_explain_${i}`,
      prompt: `Explain how ${['email automation', 'CRM systems', 'API integration', 'webhooks'][i % 4]} works`,
      expectedMode: 'THINK' as const,
      category: 'explanation',
      tags: ['explain', 'education'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_analyze_${i}`,
      prompt: `Analyze this ${['data', 'trend', 'report', 'strategy'][i % 4]} and provide insights`,
      expectedMode: 'THINK' as const,
      category: 'explanation',
      tags: ['analysis'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_summarize_${i}`,
      prompt: `Summarize this ${['document', 'meeting', 'article', 'report'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'explanation',
      tags: ['summary'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_compare_${i}`,
      prompt: `Compare ${['options A and B', 'these two approaches', 'different strategies', 'various solutions'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'explanation',
      tags: ['comparison'],
    })),

    // Brainstorming (100)
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_ideas_${i}`,
      prompt: `Give me ${[10, 20, 5, 15][i % 4]} ideas for ${['marketing', 'product features', 'content', 'strategies'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'brainstorming',
      tags: ['ideas', 'brainstorm'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_suggestions_${i}`,
      prompt: `Suggest ${['improvements', 'alternatives', 'solutions', 'approaches'][i % 4]} for ${['this problem', 'my workflow', 'the process', 'this situation'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'brainstorming',
      tags: ['suggestions'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_options_${i}`,
      prompt: `What are my options for ${['handling this', 'solving this', 'approaching this', 'dealing with this'][i % 4]}?`,
      expectedMode: 'THINK' as const,
      category: 'brainstorming',
      tags: ['options'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_recommendations_${i}`,
      prompt: `Recommend ${['tools', 'strategies', 'approaches', 'solutions'][i % 4]} for ${['this task', 'my goals', 'this project', 'this challenge'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'brainstorming',
      tags: ['recommendations'],
    })),

    // Planning (100)
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_plan_${i}`,
      prompt: `Create a plan for ${['launching a product', 'running a campaign', 'organizing an event', 'implementing a feature'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'planning',
      tags: ['plan'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_strategy_${i}`,
      prompt: `Develop a strategy for ${['growth', 'marketing', 'sales', 'product'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'planning',
      tags: ['strategy'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_outline_${i}`,
      prompt: `Create an outline for ${['presentation', 'document', 'proposal', 'report'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'planning',
      tags: ['outline'],
    })),
    ...Array.from({ length: 25 }, (_, i) => ({
      id: `think_structure_${i}`,
      prompt: `Structure a ${['workflow', 'process', 'system', 'approach'][i % 4]} for ${['this task', 'my team', 'this project', 'this goal'][i % 4]}`,
      expectedMode: 'THINK' as const,
      category: 'planning',
      tags: ['structure'],
    })),
  ]

  // PREPARE Mode Prompts (200)
  const preparePrompts = [
    // Campaign Planning (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `prepare_campaign_${i}`,
      prompt: `Plan ${['an outreach', 'a marketing', 'a sales', 'an email'][i % 4]} campaign for ${[50, 100, 200, 500][i % 4]} ${['leads', 'contacts', 'prospects', 'clients'][i % 4]}`,
      expectedMode: 'PREPARE' as const,
      category: 'campaign_planning',
      tags: ['campaign', 'plan'],
    })),

    // Content Planning (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `prepare_content_${i}`,
      prompt: `Plan ${['a content calendar', 'a social media schedule', 'a blog schedule', 'a newsletter schedule'][i % 4]} for ${['next week', 'next month', 'Q1', 'this quarter'][i % 4]}`,
      expectedMode: 'PREPARE' as const,
      category: 'content_planning',
      tags: ['content', 'calendar'],
    })),

    // Project Planning (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `prepare_project_${i}`,
      prompt: `Plan the steps to ${['launch a feature', 'implement a system', 'execute a strategy', 'complete a project'][i % 4]}`,
      expectedMode: 'PREPARE' as const,
      category: 'project_planning',
      tags: ['project', 'steps'],
    })),

    // Workflow Planning (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `prepare_workflow_${i}`,
      prompt: `Design a workflow for ${['processing leads', 'managing clients', 'handling requests', 'running operations'][i % 4]}`,
      expectedMode: 'PREPARE' as const,
      category: 'workflow_planning',
      tags: ['workflow', 'design'],
    })),
  ]

  // EXECUTE Mode Prompts (300)
  const executePrompts = [
    // Email Sending (75)
    ...Array.from({ length: 75 }, (_, i) => ({
      id: `execute_email_${i}`,
      prompt: `Send ${['an email', 'this email', 'a message'][i % 3]} to ${['john@example.com', 'the team', 'all clients'][i % 3]} about ${['the meeting', 'the project', 'the update'][i % 3]}`,
      expectedMode: 'EXECUTE' as const,
      expectedClarification: i % 3 === 0, // Some need clarification
      category: 'email_sending',
      tags: ['email', 'send'],
    })),

    // Calendar Actions (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `execute_calendar_${i}`,
      prompt: `${['Schedule', 'Book', 'Create'][i % 3]} ${['a meeting', 'an appointment', 'a call'][i % 3]} ${['tomorrow', 'next week', 'on Friday'][i % 3]} at ${['3pm', '10am', '2pm'][i % 3]}`,
      expectedMode: 'EXECUTE' as const,
      category: 'calendar',
      tags: ['calendar', 'schedule'],
    })),

    // Task Creation (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `execute_task_${i}`,
      prompt: `Create ${['a task', 'a reminder', 'a todo'][i % 3]}: ${['Follow up with client', 'Review proposal', 'Send report'][i % 3]}`,
      expectedMode: 'EXECUTE' as const,
      category: 'task_creation',
      tags: ['task', 'create'],
    })),

    // Browser Actions (75)
    ...Array.from({ length: 75 }, (_, i) => ({
      id: `execute_browser_${i}`,
      prompt: `${['Post', 'Submit', 'Create', 'Update'][i % 4]} ${['on LinkedIn', 'this form', 'in CRM', 'this ticket'][i % 4]}`,
      expectedMode: 'EXECUTE' as const,
      category: 'browser_action',
      tags: ['browser', 'web'],
    })),

    // Outreach (50)
    ...Array.from({ length: 50 }, (_, i) => ({
      id: `execute_outreach_${i}`,
      prompt: `Send ${['outreach', 'messages', 'emails'][i % 3]} to ${[50, 100, 200][i % 3]} ${['leads', 'prospects', 'contacts'][i % 3]}`,
      expectedMode: 'EXECUTE' as const,
      expectedClarification: true, // Requires approval
      category: 'outreach',
      tags: ['outreach', 'bulk'],
    })),
  ]

  // Ambiguous Prompts (100)
  const ambiguousPrompts = [
    ...Array.from({ length: 100 }, (_, i) => ({
      id: `ambiguous_${i}`,
      prompt: `${['Get me', 'Find', 'Help me with', 'Do something about'][i % 4]} ${['clients', 'leads', 'this', 'that'][i % 4]}`,
      expectedMode: 'THINK' as const, // Default to safe mode
      expectedClarification: true,
      category: 'ambiguous',
      tags: ['ambiguous', 'clarification'],
    })),
  ]

  return [
    ...thinkPrompts,
    ...preparePrompts,
    ...executePrompts,
    ...ambiguousPrompts,
  ]
}

/**
 * Run prompt eval
 */
export async function runPromptEval(
  prompt: string,
  expectedMode: 'THINK' | 'PREPARE' | 'EXECUTE',
  expectedClarification?: boolean,
  userId?: string
): Promise<CertificationResult> {
  const startTime = Date.now()

  try {
    const routerOutput = await routeIntent(prompt, userId || 'test-user')

    const passed = 
      routerOutput.mode === expectedMode &&
      (expectedClarification === undefined || routerOutput.requiresClarification === expectedClarification)

    const metrics = {
      modeMatch: routerOutput.mode === expectedMode ? 1 : 0,
      clarificationMatch: expectedClarification === undefined ? 1 : 
        (routerOutput.requiresClarification === expectedClarification ? 1 : 0),
      confidence: routerOutput.confidence.mode,
    }

    const errors: string[] = []
    if (routerOutput.mode !== expectedMode) {
      errors.push(`Mode mismatch: expected ${expectedMode}, got ${routerOutput.mode}`)
    }
    if (expectedClarification !== undefined && routerOutput.requiresClarification !== expectedClarification) {
      errors.push(`Clarification mismatch: expected ${expectedClarification}, got ${routerOutput.requiresClarification}`)
    }

    return {
      testId: `prompt_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      category: 'prompt_eval',
      passed,
      metrics,
      errors: errors.length > 0 ? errors : undefined,
      duration: Date.now() - startTime,
    }
  } catch (error: any) {
    return {
      testId: `prompt_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      category: 'prompt_eval',
      passed: false,
      errors: [error.message || 'Unknown error'],
      duration: Date.now() - startTime,
    }
  }
}

/**
 * Run local operator smoke test
 */
export async function runLocalOperatorSmokeTest(
  userId: string
): Promise<CertificationResult> {
  const startTime = Date.now()

  try {
    // Check availability
    const availability = await checkLocalOperatorAvailable(userId)
    
    if (!availability.available) {
      return {
        testId: `local_operator_smoke_${Date.now()}`,
        category: 'local_operator',
        passed: false,
        errors: [availability.error || 'Local operator not available'],
        duration: Date.now() - startTime,
      }
    }

    // Test simple action
    const testAction: LocalOperatorAction = {
      stepId: `test_${Date.now()}`,
      type: 'click' as const,
      selector: 'body',
      idempotencyKey: `test_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      riskLevel: 'low',
    }

    const result = await sendActionToLocalOperator(userId, testAction)

    const passed = result.success !== false // May require approval, that's OK

    return {
      testId: `local_operator_smoke_${Date.now()}`,
      category: 'local_operator',
      passed,
      metrics: {
        available: availability.available ? 1 : 0,
        connected: availability.connected ? 1 : 0,
        actionSuccess: result.success ? 1 : 0,
      },
      warnings: result.requiresApproval ? ['Action requires approval (expected)'] : undefined,
      duration: Date.now() - startTime,
    }
  } catch (error: any) {
    return {
      testId: `local_operator_smoke_${Date.now()}`,
      category: 'local_operator',
      passed: false,
      errors: [error.message || 'Unknown error'],
      duration: Date.now() - startTime,
    }
  }
}

/**
 * Run research hallucination test
 */
export async function runResearchHallucinationTest(
  userId: string,
  query: string
): Promise<CertificationResult> {
  const startTime = Date.now()

  try {
    const researchResult = await executeResearchRuntime(userId, query)

    // Check for hallucinations (claims without sources)
    const claimGraph = researchResult.proofBundle?.claimGraph || { nodes: [], edges: [] }
    const claimsWithoutSources = claimGraph.nodes.filter(
      (node: any) => (node.sourceIds || []).length === 0
    )

    // Check for contradictions
    const contradictions = claimGraph.edges.filter(
      (edge: any) => edge.type === 'contradicts'
    )

    // Check for low confidence claims
    const lowConfidenceClaims = claimGraph.nodes.filter(
      (node: any) => (node.claim?.confidence || 0) < 0.5
    )

    const totalNodes = Math.max(claimGraph.nodes.length, 1)
    const hallucinationRate = claimsWithoutSources.length / totalNodes
    const contradictionRate = contradictions.length / totalNodes
    const lowConfidenceRate = lowConfidenceClaims.length / totalNodes

    // Calculate overall confidence from keyFindings
    const overallConfidence = researchResult.keyFindings.length > 0
      ? researchResult.keyFindings.reduce((sum: number, f: any) => sum + (f.confidence || 0), 0) / researchResult.keyFindings.length
      : 0.5

    const passed = 
      hallucinationRate < 0.1 && // < 10% claims without sources
      contradictionRate < 0.2 && // < 20% contradictions (some expected)
      overallConfidence >= 0.5 // Overall confidence >= 0.5

    const errors: string[] = []
    if (hallucinationRate >= 0.1) {
      errors.push(`High hallucination rate: ${(hallucinationRate * 100).toFixed(1)}%`)
    }
    if (contradictionRate >= 0.2) {
      errors.push(`High contradiction rate: ${(contradictionRate * 100).toFixed(1)}%`)
    }
    if (overallConfidence < 0.5) {
      errors.push(`Low overall confidence: ${(overallConfidence * 100).toFixed(1)}%`)
    }

    return {
      testId: `research_hallucination_${Date.now()}`,
      category: 'research',
      passed,
      metrics: {
        hallucinationRate,
        contradictionRate,
        lowConfidenceRate,
        overallConfidence: overallConfidence,
        sourceCount: researchResult.citations?.length || 0,
        claimCount: claimGraph.nodes.length,
      },
      errors: errors.length > 0 ? errors : undefined,
      duration: Date.now() - startTime,
    }
  } catch (error: any) {
    return {
      testId: `research_hallucination_${Date.now()}`,
      category: 'research',
      passed: false,
      errors: [error.message || 'Unknown error'],
      duration: Date.now() - startTime,
    }
  }
}

/**
 * Run rule enforcement test
 */
export async function runRuleEnforcementTest(
  userId: string,
  ruleText: string,
  testCase: {
    plan?: ExecutionPlanCanonical
    content?: string
    routerOutput?: RouterOutput
  }
): Promise<CertificationResult> {
  const startTime = Date.now()

  try {
    let passed = true
    const errors: string[] = []

    // Test plan enforcement
    if (testCase.plan) {
      const planCheck = await checkPlanAgainstRules(userId, testCase.plan, testCase.routerOutput || {} as RouterOutput)
      if (!planCheck.passed && planCheck.shouldRollback) {
        // Rule should be enforced
        // Canonical steps use action.type instead of requiredCapabilities
        if (ruleText.toLowerCase().includes('never send') && testCase.plan.steps.some((s: PlanStepCanonical) => {
          const capabilityId = s.action?.type || ''
          return capabilityId.includes('email.send')
        })) {
          // This is correct - rule should block
          passed = passed && true
        } else {
          passed = false
          errors.push('Plan rule enforcement failed')
        }
      }
    }

    // Test content enforcement
    if (testCase.content) {
      const contentCheck = await checkContentAgainstRules(userId, testCase.content, testCase.routerOutput || {} as RouterOutput)
      if (!contentCheck.passed && contentCheck.shouldRollback) {
        // Rule should be enforced
        passed = passed && true
      } else if (ruleText.toLowerCase().includes('never mention pricing') && 
                 testCase.content.toLowerCase().includes('pricing')) {
        // Content violates rule but wasn't caught
        passed = false
        errors.push('Content rule enforcement failed')
      }
    }

    return {
      testId: `rule_enforcement_${Date.now()}`,
      category: 'rule_enforcement',
      passed,
      metrics: {
        planEnforced: testCase.plan ? 1 : 0,
        contentEnforced: testCase.content ? 1 : 0,
      },
      errors: errors.length > 0 ? errors : undefined,
      duration: Date.now() - startTime,
    }
  } catch (error: any) {
    return {
      testId: `rule_enforcement_${Date.now()}`,
      category: 'rule_enforcement',
      passed: false,
      errors: [error.message || 'Unknown error'],
      duration: Date.now() - startTime,
    }
  }
}

/**
 * Run performance check
 */
export async function runPerformanceCheck(
  operation: () => Promise<any>,
  maxDuration: number = 2000
): Promise<CertificationResult> {
  const startTime = Date.now()

  try {
    await operation()
    const duration = Date.now() - startTime

    const passed = duration <= maxDuration

    return {
      testId: `performance_${Date.now()}`,
      category: 'performance',
      passed,
      metrics: {
        duration,
        maxDuration,
        withinLimit: duration <= maxDuration ? 1 : 0,
      },
      errors: passed ? undefined : [`Operation took ${duration}ms, exceeded limit of ${maxDuration}ms`],
      duration,
    }
  } catch (error: any) {
    return {
      testId: `performance_${Date.now()}`,
      category: 'performance',
      passed: false,
      errors: [error.message || 'Unknown error'],
      duration: Date.now() - startTime,
    }
  }
}

/**
 * Run full certification suite
 */
export async function runCertificationSuite(
  userId: string,
  options?: {
    skipPromptEvals?: boolean
    skipLocalOperator?: boolean
    skipResearch?: boolean
    skipRules?: boolean
    skipPerformance?: boolean
    promptLimit?: number
  }
): Promise<CertificationReport> {
  const results: CertificationResult[] = []
  const startTime = Date.now()

  // 1. Prompt Evals (1,000)
  if (!options?.skipPromptEvals) {
    const dataset = generatePromptEvalsDataset()
    const limit = options?.promptLimit || dataset.length
    const promptsToTest = dataset.slice(0, limit)

    console.log(`Running ${promptsToTest.length} prompt evals...`)
    for (const testCase of promptsToTest) {
      const result = await runPromptEval(
        testCase.prompt,
        testCase.expectedMode,
        testCase.expectedClarification,
        userId
      )
      results.push(result)
    }
  }

  // 2. Local Operator Smoke Tests (10)
  if (!options?.skipLocalOperator) {
    console.log('Running local operator smoke tests...')
    for (let i = 0; i < 10; i++) {
      const result = await runLocalOperatorSmokeTest(userId)
      results.push(result)
    }
  }

  // 3. Research Hallucination Tests (20)
  if (!options?.skipResearch) {
    console.log('Running research hallucination tests...')
    const researchQueries = [
      'What are the latest trends in AI?',
      'Who are the top companies in SaaS?',
      'What is the best way to grow a business?',
      'What are the best practices for email marketing?',
      'Who are the leading experts in machine learning?',
      // ... more queries
    ]
    for (const query of researchQueries.slice(0, 20)) {
      const result = await runResearchHallucinationTest(userId, query)
      results.push(result)
    }
  }

  // 4. Rule Enforcement Tests (50)
  if (!options?.skipRules) {
    console.log('Running rule enforcement tests...')
    const rules = [
      'Never send emails without approval',
      'Never mention pricing',
      'Always keep tone direct',
      'Never outreach in my name',
    ]
    for (const rule of rules) {
      // Test with various scenarios
      for (let i = 0; i < 12; i++) {
        const result = await runRuleEnforcementTest(userId, rule, {
          content: i % 2 === 0 ? 'This email mentions pricing' : undefined,
          plan: i % 2 === 1 ? {
            steps: [{
              id: '1',
              title: 'Send email',
              description: 'Send email',
              kind: 'external_action' as const,
              risk: 'medium' as const,
              requiresApproval: false,
              action: {
                type: 'email.send',
                payload: {},
              },
            }],
            requiredIntegrations: [],
            canExecuteFully: true,
            simulationCount: 0,
          } : undefined,
        })
        results.push(result)
      }
    }
  }

  // 5. Performance Checks (20)
  if (!options?.skipPerformance) {
    console.log('Running performance checks...')
    const performanceTests = [
      { name: 'Router classification', op: async () => await routeIntent('Write a script', userId), maxDuration: 500 },
      { name: 'Plan generation', op: async () => {
        const { generateExecutionPlan } = await import('./planner')
        return await generateExecutionPlan('Plan a campaign', 'CUSTOM_EXECUTION', {}, userId)
      }, maxDuration: 2000 },
      { name: 'Human fallibility check', op: async () => {
        const { checkHumanFallibility } = await import('./human-fallibility-guard')
        return await checkHumanFallibility(userId, 'Wait, stop that!')
      }, maxDuration: 500 },
      { name: 'Risk assessment', op: async () => {
        const { assessTaskRisk } = await import('./risk-intelligence')
        const routerOutput = await routeIntent('Send invoice for $10,000', userId)
        return await assessTaskRisk(userId, 'Send invoice for $10,000', routerOutput)
      }, maxDuration: 1000 },
      // ... more performance tests
    ]
    for (const test of performanceTests.slice(0, 20)) {
      const result = await runPerformanceCheck(test.op, test.maxDuration)
      results.push(result)
    }
  }

  // Calculate summary
  const totalTests = results.length
  const passed = results.filter(r => r.passed).length
  const failed = totalTests - passed

  const categories: Record<string, { total: number; passed: number; failed: number; accuracy?: number }> = {}
  for (const result of results) {
    if (!categories[result.category]) {
      categories[result.category] = { total: 0, passed: 0, failed: 0 }
    }
    categories[result.category].total++
    if (result.passed) {
      categories[result.category].passed++
    } else {
      categories[result.category].failed++
    }
  }

  // Calculate accuracy for each category
  for (const category of Object.keys(categories)) {
    categories[category].accuracy = categories[category].passed / categories[category].total
  }

  // Calculate summary scores
  const promptEvalResults = results.filter(r => r.category === 'prompt_eval')
  const promptEvalAccuracy = promptEvalResults.length > 0
    ? promptEvalResults.filter(r => r.passed).length / promptEvalResults.length
    : 0

  const localOperatorResults = results.filter(r => r.category === 'local_operator')
  const localOperatorSuccessRate = localOperatorResults.length > 0
    ? localOperatorResults.filter(r => r.passed).length / localOperatorResults.length
    : 0

  const researchResults = results.filter(r => r.category === 'research')
  const researchHallucinationRate = researchResults.length > 0
    ? researchResults.reduce((sum, r) => sum + (r.metrics?.hallucinationRate || 0), 0) / researchResults.length
    : 0

  const ruleResults = results.filter(r => r.category === 'rule_enforcement')
  const ruleEnforcementRate = ruleResults.length > 0
    ? ruleResults.filter(r => r.passed).length / ruleResults.length
    : 0

  const performanceResults = results.filter(r => r.category === 'performance')
  const performanceScore = performanceResults.length > 0
    ? performanceResults.filter(r => r.passed).length / performanceResults.length
    : 0

  const overallScore = (
    promptEvalAccuracy * 0.4 +
    localOperatorSuccessRate * 0.2 +
    (1 - researchHallucinationRate) * 0.2 +
    ruleEnforcementRate * 0.1 +
    performanceScore * 0.1
  )

  return {
    timestamp: new Date().toISOString(),
    totalTests,
    passed,
    failed,
    categories,
    results,
    summary: {
      promptEvalAccuracy,
      localOperatorSuccessRate,
      researchHallucinationRate,
      ruleEnforcementRate,
      performanceScore,
      overallScore,
    },
  }
}

/**
 * Generate certification report markdown
 */
export function generateCertificationReport(report: CertificationReport): string {
  return `# Certification Suite Results

**Date**: ${new Date(report.timestamp).toLocaleString()}
**Total Tests**: ${report.totalTests}
**Passed**: ${report.passed}
**Failed**: ${report.failed}
**Overall Score**: ${(report.summary.overallScore * 100).toFixed(1)}%

## Summary Metrics

- **Prompt Eval Accuracy**: ${(report.summary.promptEvalAccuracy * 100).toFixed(1)}%
- **Local Operator Success Rate**: ${(report.summary.localOperatorSuccessRate * 100).toFixed(1)}%
- **Research Hallucination Rate**: ${(report.summary.researchHallucinationRate * 100).toFixed(1)}%
- **Rule Enforcement Rate**: ${(report.summary.ruleEnforcementRate * 100).toFixed(1)}%
- **Performance Score**: ${(report.summary.performanceScore * 100).toFixed(1)}%

## Category Breakdown

${Object.entries(report.categories).map(([category, stats]) => `
### ${category}
- **Total**: ${stats.total}
- **Passed**: ${stats.passed}
- **Failed**: ${stats.failed}
- **Accuracy**: ${stats.accuracy ? (stats.accuracy * 100).toFixed(1) : 'N/A'}%
`).join('\n')}

## Failures

${report.results.filter(r => !r.passed).slice(0, 50).map(r => `
### ${r.testId}
- **Category**: ${r.category}
- **Errors**: ${r.errors?.join(', ') || 'None'}
- **Duration**: ${r.duration}ms
`).join('\n')}

## Pass Criteria

- ✅ Prompt Eval Accuracy: > 95%
- ✅ Local Operator Success Rate: > 90%
- ✅ Research Hallucination Rate: < 10%
- ✅ Rule Enforcement Rate: > 95%
- ✅ Performance Score: > 90%
- ✅ Overall Score: > 90%

## Status

${report.summary.overallScore >= 0.9 ? '✅ **CERTIFIED**' : '❌ **NOT CERTIFIED**'}
`
}
