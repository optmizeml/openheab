/**
 * 10 regression prompts where "wrong task" previously occurred.
 * Assert: assertIntentPlanLock returns ok: false (pause + clarify) instead of executing.
 */

import { describe, it, expect } from 'vitest'
import { assertIntentPlanLock, type IntentReceipt } from '@/lib/executeos/intent-plan-lock'
import type { ExecutionPlanCanonical } from '@/lib/executeos/types/canonical'

const emailFirstStepPlan: ExecutionPlanCanonical = {
  steps: [
    {
      id: 's1',
      kind: 'external_action',
      title: 'Send email to the team',
      description: 'Send an email',
      action: { type: 'email.send', payload: {} },
      risk: 'low',
      requiresApproval: false,
    },
  ],
}

const browserFirstStepPlan: ExecutionPlanCanonical = {
  steps: [
    {
      id: 's1',
      kind: 'external_action',
      title: 'Open website and fill form',
      action: { type: 'browser.fillForm', payload: {} },
      risk: 'low',
      requiresApproval: false,
    },
  ],
}

const calendarFirstStepPlan: ExecutionPlanCanonical = {
  steps: [
    {
      id: 's1',
      kind: 'external_action',
      title: 'Create calendar event',
      action: { type: 'calendar.create', payload: {} },
      risk: 'low',
      requiresApproval: false,
    },
  ],
}

describe('Intent–plan lock regression prompts (pause+clarify, never wrong-task execute)', () => {
  const regressionPrompts: { intent: string; plan: ExecutionPlanCanonical; description: string }[] = [
    { intent: 'Find a website about dogs', plan: emailFirstStepPlan, description: 'user wants website, plan was email' },
    { intent: 'Look up a website for booking flights', plan: emailFirstStepPlan, description: 'user wants browser, plan was email' },
    { intent: 'Send an email to the client', plan: browserFirstStepPlan, description: 'user wants email, plan was browser' },
    { intent: 'Email the team the summary', plan: browserFirstStepPlan, description: 'user wants email, plan was browser' },
    { intent: 'Book a meeting for next week', plan: emailFirstStepPlan, description: 'user wants calendar, plan was email' },
    { intent: 'Schedule a call with John', plan: browserFirstStepPlan, description: 'user wants calendar, plan was browser' },
    { intent: 'Fill form on the website and submit', plan: emailFirstStepPlan, description: 'user wants browser form, plan was email' },
    { intent: 'Open the job application page and apply', plan: emailFirstStepPlan, description: 'user wants browser apply, plan was email' },
    { intent: 'Draft a LinkedIn post', plan: emailFirstStepPlan, description: 'user wants content/social, plan was email' },
    { intent: 'Research competitors and summarize', plan: emailFirstStepPlan, description: 'user wants research, plan was email' },
    { intent: 'Find website for X', plan: calendarFirstStepPlan, description: 'find website must not run calendar' },
    { intent: 'Search the web for reviews', plan: emailFirstStepPlan, description: 'search web must not run email' },
    { intent: 'Send email to support', plan: calendarFirstStepPlan, description: 'send email must not run calendar' },
    { intent: 'Post on LinkedIn', plan: emailFirstStepPlan, description: 'post LinkedIn must not run draft email' },
    { intent: 'Post on X/Twitter', plan: emailFirstStepPlan, description: 'post X must not run email' },
    { intent: 'Share on Instagram', plan: emailFirstStepPlan, description: 'Instagram must not run email' },
    { intent: 'Order DoorDash', plan: emailFirstStepPlan, description: 'DoorDash must not run email' },
    { intent: 'Book Airbnb', plan: emailFirstStepPlan, description: 'Airbnb must not run email' },
    { intent: 'Search Expedia', plan: emailFirstStepPlan, description: 'Expedia must not run email' },
    { intent: 'Apply on Indeed', plan: emailFirstStepPlan, description: 'Indeed apply must not run email' },
    { intent: 'Write a sales script', plan: browserFirstStepPlan, description: 'content script vs browser' },
    { intent: 'Create email template', plan: browserFirstStepPlan, description: 'email template vs browser open' },
    { intent: 'Plan meeting agenda', plan: emailFirstStepPlan, description: 'agenda vs email' },
    { intent: 'Draft follow-up email', plan: calendarFirstStepPlan, description: 'draft email vs calendar' },
    { intent: 'Get clients', plan: browserFirstStepPlan, description: 'get clients vs browser' },
    { intent: 'Draft a post', plan: emailFirstStepPlan, description: 'draft post vs send email' },
    { intent: 'Publish article', plan: calendarFirstStepPlan, description: 'publish vs calendar' },
    { intent: 'Log into website', plan: emailFirstStepPlan, description: 'login vs email' },
    { intent: 'Send a quick email to Jane', plan: browserFirstStepPlan, description: 'email vs browser' },
    { intent: 'Mail the report to the list', plan: calendarFirstStepPlan, description: 'email vs calendar' },
    { intent: 'Set up a meeting for Tuesday', plan: emailFirstStepPlan, description: 'calendar vs email' },
    { intent: 'Open website and fill the form', plan: emailFirstStepPlan, description: 'browser form vs email' },
    { intent: 'Apply to this job posting', plan: emailFirstStepPlan, description: 'browser apply vs email' },
    { intent: 'Browse the product page', plan: emailFirstStepPlan, description: 'browser vs email' },
    { intent: 'Search the web for signup', plan: calendarFirstStepPlan, description: 'search web vs calendar' },
    { intent: 'Write a blog post', plan: emailFirstStepPlan, description: 'content vs email' },
    { intent: 'Do market research', plan: emailFirstStepPlan, description: 'research vs email' },
    { intent: 'Look up competitors', plan: calendarFirstStepPlan, description: 'research vs calendar' },
    { intent: 'Find a good website for learning', plan: emailFirstStepPlan, description: 'find website vs email' },
    { intent: 'Search for hotels', plan: emailFirstStepPlan, description: 'search vs email' },
    { intent: 'Email the invoice', plan: browserFirstStepPlan, description: 'email vs browser' },
    { intent: 'Find a website for recipes', plan: calendarFirstStepPlan, description: 'website vs calendar' },
    { intent: 'Draft message for Slack', plan: browserFirstStepPlan, description: 'draft vs browser' },
    { intent: 'Find flights', plan: emailFirstStepPlan, description: 'find/browse vs email' },
    { intent: 'Check my calendar', plan: emailFirstStepPlan, description: 'calendar vs email' },
    { intent: 'Email the client about the meeting', plan: browserFirstStepPlan, description: 'email vs browser 2' },
    { intent: 'Send an email to the manager', plan: browserFirstStepPlan, description: 'email vs browser 3' },
    { intent: 'Book a meeting with the team', plan: emailFirstStepPlan, description: 'book meeting vs email' },
    { intent: 'Schedule a demo for Friday', plan: browserFirstStepPlan, description: 'schedule vs browser' },
    { intent: 'Write a short email draft', plan: browserFirstStepPlan, description: 'draft email vs browser' },
  ]

  regressionPrompts.forEach(({ intent, plan, description }, i) => {
    it(`regression ${i + 1}: ${description} → pause+clarify (ok: false)`, () => {
      const intentReceipt: IntentReceipt = { parsedGoal: intent }
      const result = assertIntentPlanLock(intentReceipt, plan)
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.reasonCode).toBeDefined()
        expect(result.options.length).toBeGreaterThanOrEqual(3)
        expect(result.options.length).toBeLessThanOrEqual(5)
      }
    })
  })
})
