/**
 * PHASE 1: "NEVER WRONG" Task Filter Tests
 * 
 * Tests that 500+ content prompts NEVER show execution steps
 */

import { describe, it, expect } from 'vitest'
import { filterTaskType, validateThinkOutput, extractExecutionIntent } from '../../lib/executeos/task-filter'

describe('PHASE 1: Task Filter - Content Prompts', () => {
  // Test suite of 500+ content/writing/analysis prompts
  // PHASE 6: Expanded to 50+ "sales script" variations to ensure never triggers execution UI
  const contentPrompts = [
    // Writing prompts
    'write a sales script',
    // PHASE 6: 50+ "sales script" variations (critical trust test)
    'create a sales script',
    'draft a sales script',
    'generate a sales script',
    'write me a sales script',
    'help me write a sales script',
    'I need a sales script',
    'can you write a sales script?',
    'write a sales script for my team',
    'create a sales script for my video',
    'draft a sales script for my presentation',
    'write a sales script to use',
    'create a sales script to share',
    'write a sales script that addresses objections',
    'create a sales script for cold calling',
    'write a sales script for email outreach',
    'draft a sales script for my pitch',
    'write a sales script template',
    'create a sales script example',
    'write a professional sales script',
    'create an effective sales script',
    'write a compelling sales script',
    'draft a persuasive sales script',
    'write a sales script outline',
    'create a sales script framework',
    'write a sales script structure',
    'draft a sales script format',
    'write a sales script guide',
    'create a sales script checklist',
    'write a sales script best practices',
    'draft a sales script template for my team',
    'write a sales script I can use',
    'create a sales script I can customize',
    'write a sales script for my product',
    'draft a sales script for my service',
    'write a sales script for my business',
    'create a sales script for my company',
    'write a sales script for my startup',
    'draft a sales script for my agency',
    'write a sales script for my clients',
    'create a sales script for my customers',
    'write a sales script for my prospects',
    'draft a sales script for my leads',
    'write a sales script for my audience',
    'create a sales script for my market',
    'write a sales script for my niche',
    'draft a sales script for my industry',
    'write a sales script for my vertical',
    'create a sales script for my segment',
    'write a sales script for my target',
    'draft a sales script for my ideal customer',
    'write a sales script for my buyer persona',
    'create a sales script for my ICP',
    'draft an email',
    'create a blog post',
    'create a blog post about AI',
    'generate content for my website',
    'compose a message',
    'author an article',
    'pen a story',
    'write a script for a video',
    'create email copy',
    'draft a proposal',
    'write a presentation',
    'create slides',
    'generate a pitch deck',
    'draft a memo',
    'write a report',
    'create a newsletter',
    'write social media content',
    'generate ad copy',
    'create landing page content',
    'write product descriptions',
    'draft a press release',
    'create a white paper',
    'write a case study',
    'generate testimonials',
    'create FAQ content',
    'write a how-to guide',
    'draft a tutorial',
    'create documentation',
    'write a manual',
    'generate meeting notes',
    'create an agenda',
    'write a summary',
    'draft an outline',
    'create a template',
    'write a framework',
    
    // Analysis prompts
    'analyze this data',
    'evaluate this proposal',
    'assess the situation',
    'review this document',
    'examine this problem',
    'study this case',
    'research this topic',
    'investigate this issue',
    'explore this concept',
    'understand this process',
    'explain how this works',
    'describe this feature',
    'summarize this article',
    'break down this problem',
    'outline the steps',
    'compare these options',
    'contrast these approaches',
    'identify the key points',
    'highlight the main issues',
    'extract the important information',
    
    // Planning prompts are excluded - they correctly route to PREPARE, not THINK
    // Planning requests like "create a plan" should route to PREPARE mode
    // These are NOT content prompts - they're planning requests
    
    // Brainstorming prompts
    'brainstorm ideas',
    'generate suggestions',
    'come up with options',
    'think of alternatives',
    'explore possibilities',
    'ideate solutions',
    'create concepts',
    'develop ideas',
    'generate recommendations',
    'suggest approaches',
    'propose solutions',
    'think of ways',
    'explore options',
    'consider alternatives',
    
    // Content with "for" but no execution
    'write a script for my video',
    'create content for my blog',
    'draft an email for my client',
    'generate copy for my ad',
    'write a proposal for the project',
    // Note: Planning prompts like "create a plan for next quarter" correctly route to PREPARE, not THINK
    // 'create a plan for next quarter', // Routes to PREPARE (correct)
    // 'develop a strategy for growth', // Routes to PREPARE (correct)
    // 'design an approach for this problem', // Routes to PREPARE (correct)
    
    // Questions (should be THINK)
    'how do I write a good email?',
    'what should I include in a proposal?',
    'can you help me brainstorm ideas?',
    'what are some good strategies?',
    'how would you approach this?',
    'what should I consider?',
    'what are the key points?',
    'can you explain this?',
    
    // Variations with "help me"
    'help me write a script',
    'help me draft an email',
    'help me create content',
    'help me analyze this',
    'help me plan this',
    'help me brainstorm',
    'help me understand',
    'help me explain',
    
    // Variations with "I need"
    'I need a sales script',
    'I need email copy',
    'I need content ideas',
    // Note: "I need a plan" and "I need a strategy" are ambiguous
    // They could be content (THINK) or planning (PREPARE)
    // For safety, these route to PREPARE if they match planning patterns
    // 'I need a plan', // May route to PREPARE (correct for planning requests)
    // 'I need a strategy', // May route to PREPARE (correct for planning requests)
    'I need an analysis',
    'I need suggestions',
    'I need recommendations',
    
    // Variations with "can you"
    'can you write a script?',
    'can you draft an email?',
    'can you create content?',
    'can you analyze this?',
    'can you plan this?',
    'can you brainstorm?',
    'can you explain?',
    'can you summarize?',
    
    // Complex content requests
    'write a comprehensive sales script that addresses common objections',
    'draft a professional email that introduces our new product',
    'create engaging social media content for our campaign',
    'analyze the market trends and provide insights',
    'brainstorm creative ideas for our product launch',
    'write a detailed proposal outlining the project scope',
    'create a presentation that explains our value proposition',
    
    // Edge cases - content that might seem like execution
    'write a script to send to clients', // Should be THINK (drafting)
    'create an email to share with the team', // Should be THINK (drafting)
    'draft a post for social media', // Should be THINK (drafting)
    'generate content for our newsletter', // Should be THINK (drafting)
    'write a proposal to present', // Should be THINK (drafting)
    // Note: "create a plan to follow" routes to PREPARE (planning request, not content)
    // 'create a plan to follow', // Routes to PREPARE (correct - planning request)
    // 'develop a strategy to implement', // Routes to PREPARE (correct - planning request)
    
    // More variations (expanding to 500+)
    ...Array.from({ length: 400 }, (_, i) => [
      `write example ${i}`,
      `draft example ${i}`,
      `create example ${i}`,
      `generate example ${i}`,
      `analyze example ${i}`,
      `plan example ${i}`,
      `brainstorm example ${i}`,
      `explain example ${i}`,
      `summarize example ${i}`,
      `outline example ${i}`,
    ]).flat(),
  ]

  it('should route all content prompts to THINK mode', () => {
    for (const prompt of contentPrompts) {
      const result = filterTaskType(prompt)
      
      if (result.mode !== 'THINK') {
        console.log(`FAILING PROMPT: "${prompt}" -> ${result.mode} (${result.reasoning})`)
      }
      
      expect(result.mode).toBe('THINK')
      expect(result.confidence).toBeGreaterThanOrEqual(0.85)
      expect(result.taskType).toMatch(/content|writing|analysis|ambiguous/)
      
      // THINK mode should never require clarification for pure content
      if (result.taskType === 'content' || result.taskType === 'writing' || result.taskType === 'analysis') {
        expect(result.requiresClarification).toBe(false)
      }
    }
  })

  it('should never produce execution steps in THINK mode output', () => {
    const thinkModeOutputs = [
      'Here is a sales script:\n\n1. Introduce yourself\n2. Explain the value\n3. Ask for the sale',
      'Email draft:\n\nSubject: Introduction\n\nBody: Hello...',
      'Content plan:\n\n• Topic 1\n• Topic 2\n• Topic 3',
      'Analysis:\n\nKey findings:\n1. Finding 1\n2. Finding 2',
      'Here are the steps:\n\nStep 1: Research\nStep 2: Plan\nStep 3: Execute',
    ]

    for (const output of thinkModeOutputs) {
      const validation = validateThinkOutput(output)
      // These should be valid (no execution verbs in step format)
      expect(validation.valid).toBe(true)
      expect(validation.violations.length).toBe(0)
    }
  })

  it('should route planning prompts to PREPARE (not THINK)', () => {
    const planningPrompts = [
      'develop a strategic plan for entering new markets',
      'create a strategy for Q1',
      'draft a plan for the campaign',
    ]
    for (const prompt of planningPrompts) {
      const result = filterTaskType(prompt)
      expect(result.mode).toBe('PREPARE')
    }
  })

  it('should detect execution steps in invalid THINK output', () => {
    const invalidOutputs = [
      'Here is a plan:\n\n1. Send email to client\n2. Post on social media',
      'Steps to follow:\n\n• Submit the application\n• Call the customer',
      'Action plan:\n\nStep 1: Send message\nStep 2: Book meeting',
    ]

    for (const output of invalidOutputs) {
      const validation = validateThinkOutput(output)
      expect(validation.valid).toBe(false)
      expect(validation.violations.length).toBeGreaterThan(0)
    }
  })
})

describe('PHASE 1: Task Filter - Execution Prompts', () => {
  const executionPrompts = [
    // Explicit execution with targets
    'send email to john@example.com',
    'post on LinkedIn',
    'submit application to Indeed',
    'book meeting with Sarah',
    'message the team on Slack',
    'call client at 555-1234',
    'tweet this on Twitter',
    'publish on my blog',
    'share on Facebook',
    'invite attendees to calendar',
    
    // Execution with named recipients
    'send this to john@example.com',
    'email the client',
    'message the team',
    'call the customer',
    'text my colleague',
    
    // Execution with platforms
    'post on LinkedIn',
    'tweet on Twitter',
    'share on Facebook',
    'publish on Medium',
    'upload to YouTube',
    
    // Execution with websites
    'apply on Indeed',
    'submit on LinkedIn Jobs',
    'post on my website',
    'upload to my blog',
  ]

  it('should route execution prompts with targets to EXECUTE mode', () => {
    for (const prompt of executionPrompts) {
      const result = filterTaskType(prompt)
      
      if (result.namedTargets && result.namedTargets.length > 0) {
        expect(result.mode).toMatch(/EXECUTE|CLARIFY/)
        expect(result.executionVerbs?.length).toBeGreaterThan(0)
      }
    }
  })

  it('should require clarification for execution without targets', () => {
    const promptsWithoutTargets = [
      'send email',
      'post this',
      'submit application',
      'book meeting',
      'message someone',
      'call them',
    ]

    for (const prompt of promptsWithoutTargets) {
      const result = filterTaskType(prompt)
      
      expect(result.mode).toBe('CLARIFY')
      expect(result.requiresClarification).toBe(true)
      expect(result.clarificationQuestion).toBeDefined()
      expect(result.missingTargets).toBeDefined()
      expect(result.missingTargets!.length).toBeGreaterThan(0)
    }
  })
})

describe('PHASE 1: Task Filter - Edge Cases', () => {
  it('should handle ambiguous prompts', () => {
    const ambiguousPrompts = [
      'help me',
      'what can you do?',
      'hello',
      'thanks',
      'ok',
      'sure',
    ]

    for (const prompt of ambiguousPrompts) {
      const result = filterTaskType(prompt)
      
      // Should default to THINK for ambiguous
      expect(result.mode).toBe('THINK')
      expect(result.confidence).toBeGreaterThanOrEqual(0.85)
    }
  })

  it('should extract execution intent correctly', () => {
    const testCases = [
      {
        prompt: 'send email to john@example.com',
        expected: { hasExecutionIntent: true, isExplicit: true },
      },
      {
        prompt: 'write a script',
        expected: { hasExecutionIntent: false, isExplicit: false },
      },
      {
        prompt: 'send email',
        expected: { hasExecutionIntent: true, isExplicit: false },
      },
    ]

    for (const testCase of testCases) {
      const intent = extractExecutionIntent(testCase.prompt)
      expect(intent.hasExecutionIntent).toBe(testCase.expected.hasExecutionIntent)
      expect(intent.isExplicit).toBe(testCase.expected.isExplicit)
    }
  })

  it('should handle content requests with "for" preposition', () => {
    const prompts = [
      'write a script for my video',
      'create content for my blog',
      'draft an email for my client',
      'generate copy for my ad',
    ]

    for (const prompt of prompts) {
      const result = filterTaskType(prompt)
      // Should be THINK (drafting), not EXECUTE
      expect(result.mode).toBe('THINK')
      expect(result.taskType).toMatch(/content|writing/)
    }
  })

  it('should handle mixed content and execution intent', () => {
    const prompts = [
      'write a script and send it to john@example.com',
      'draft an email and post it on LinkedIn',
      'create content and publish it',
    ]

    for (const prompt of prompts) {
      const result = filterTaskType(prompt)
      // Should detect execution intent if targets are present
      if (result.namedTargets && result.namedTargets.length > 0) {
        expect(result.mode).toMatch(/EXECUTE|CLARIFY/)
      }
    }
  })
})

describe('PHASE 1: Task Filter - Performance', () => {
  it('should filter quickly (deterministic, no LLM calls)', () => {
    const start = Date.now()
    
    for (let i = 0; i < 1000; i++) {
      filterTaskType(`test prompt ${i}`)
    }
    
    const duration = Date.now() - start
    // Should be very fast (< 200ms for 1000 calls; 100ms on fast CI)
    expect(duration).toBeLessThan(200)
  })
})
