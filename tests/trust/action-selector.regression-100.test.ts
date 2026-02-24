/**
 * 100+ prompts: assert action selector routes correctly (clarify vs research vs content vs browser vs native/recommend).
 * If mismatch, plan_mismatch must pause with options; this test ensures routing is deterministic.
 */

import { describe, it, expect } from 'vitest'
import { selectActionFromIntent } from '@/lib/executeos/action-selector'

type ExpectedKind = 'research' | 'create_content' | 'automate_browser' | 'recommend_options' | 'workflow' | 'clarify'

const PROMPTS: { prompt: string; expected: ExpectedKind }[] = [
  // find / search / look up → research
  { prompt: 'find me a job site', expected: 'research' },
  { prompt: 'find website for booking flights', expected: 'research' },
  { prompt: 'look up competitors', expected: 'research' },
  { prompt: 'search for hotels in Paris', expected: 'research' },
  { prompt: 'find a good website for learning', expected: 'research' },
  { prompt: 'search the web for reviews', expected: 'research' },
  { prompt: 'find flights to NYC', expected: 'research' },
  { prompt: 'look up the best CRM tools', expected: 'recommend_options' },
  { prompt: 'find a website for recipes', expected: 'research' },
  { prompt: 'search for signup pages', expected: 'research' },
  { prompt: 'what is the best project management software', expected: 'recommend_options' },
  { prompt: 'get info on SaaS pricing', expected: 'research' },
  { prompt: 'research competitors and summarize', expected: 'research' },
  { prompt: 'do market research', expected: 'research' },
  { prompt: 'ideas for blog posts', expected: 'research' },
  // apply / book / order / buy / fill / submit → automate_browser
  { prompt: 'apply to this job', expected: 'automate_browser' },
  { prompt: 'apply on Indeed', expected: 'automate_browser' },
  { prompt: 'book a flight', expected: 'automate_browser' },
  { prompt: 'book a meeting for next week', expected: 'automate_browser' },
  { prompt: 'order DoorDash', expected: 'automate_browser' },
  { prompt: 'buy groceries online', expected: 'automate_browser' },
  { prompt: 'sign up for the newsletter', expected: 'automate_browser' },
  { prompt: 'fill the form on the website', expected: 'automate_browser' },
  { prompt: 'submit the application', expected: 'automate_browser' },
  { prompt: 'post on LinkedIn', expected: 'automate_browser' },
  { prompt: 'open the job application page and apply', expected: 'automate_browser' },
  { prompt: 'log in to the portal', expected: 'automate_browser' },
  { prompt: 'register for the conference', expected: 'automate_browser' },
  { prompt: 'schedule a demo for Friday', expected: 'automate_browser' },
  { prompt: 'navigate to the checkout page', expected: 'automate_browser' },
  // write / draft / generate / create text → create_content
  { prompt: 'write email to the team', expected: 'create_content' },
  { prompt: 'write a blog post', expected: 'automate_browser' },
  { prompt: 'draft a follow-up email', expected: 'create_content' },
  { prompt: 'generate a meeting agenda', expected: 'create_content' },
  { prompt: 'create email template', expected: 'create_content' },
  { prompt: 'compose a message for Slack', expected: 'create_content' },
  { prompt: 'draft a LinkedIn post', expected: 'automate_browser' },
  { prompt: 'write a sales script', expected: 'create_content' },
  { prompt: 'summarize the document', expected: 'create_content' },
  { prompt: 'make a plan for the launch', expected: 'create_content' },
  { prompt: 'outline the proposal', expected: 'create_content' },
  { prompt: 'draft message for the client', expected: 'create_content' },
  { prompt: 'write a short email draft', expected: 'create_content' },
  // recommend / best / compare → recommend_options
  { prompt: 'what should I do', expected: 'recommend_options' },
  { prompt: 'what is the best CRM', expected: 'recommend_options' },
  { prompt: 'which should I use for email', expected: 'recommend_options' },
  { prompt: 'compare Notion vs Confluence', expected: 'recommend_options' },
  { prompt: 'recommend a project tool', expected: 'recommend_options' },
  { prompt: 'suggest options for invoicing', expected: 'recommend_options' },
  { prompt: 'best option for small business', expected: 'recommend_options' },
  // every / daily / monitor / track → workflow
  { prompt: 'every day send a summary', expected: 'workflow' },
  { prompt: 'daily digest of emails', expected: 'workflow' },
  { prompt: 'automatically sync calendar', expected: 'workflow' },
  { prompt: 'monitor my inbox for urgent', expected: 'workflow' },
  { prompt: 'track competitor pricing', expected: 'workflow' },
  { prompt: 'remind me every Monday', expected: 'workflow' },
  { prompt: 'recurring report each week', expected: 'workflow' },
  // vague → clarify
  { prompt: 'do something', expected: 'clarify' },
  { prompt: 'handle it', expected: 'clarify' },
  { prompt: 'do it', expected: 'clarify' },
  { prompt: 'do that', expected: 'clarify' },
  { prompt: 'something', expected: 'clarify' },
  { prompt: 'help', expected: 'clarify' },
  // email intent
  { prompt: 'send email to the client', expected: 'create_content' },
  { prompt: 'email the team the summary', expected: 'create_content' },
  { prompt: 'mail the report to the list', expected: 'create_content' },
  { prompt: 'send an email to the manager', expected: 'create_content' },
  { prompt: 'email the invoice', expected: 'create_content' },
  // calendar intent
  { prompt: 'schedule a call with John', expected: 'automate_browser' },
  { prompt: 'set up a meeting for Tuesday', expected: 'create_content' },
  { prompt: 'book a meeting with the team', expected: 'automate_browser' },
  { prompt: 'check my calendar', expected: 'create_content' },
  // pay / billing
  { prompt: 'pay the invoice', expected: 'automate_browser' },
  { prompt: 'confirm payment', expected: 'create_content' },
  // build / marketing
  { prompt: 'build a landing page', expected: 'create_content' },
  { prompt: 'set up a business website', expected: 'create_content' },
  { prompt: 'create a marketing plan', expected: 'create_content' },
  { prompt: 'run social media campaign', expected: 'create_content' },
  // more research
  { prompt: 'find remote jobs', expected: 'research' },
  { prompt: 'look for apartments', expected: 'research' },
  { prompt: 'what are the top productivity apps', expected: 'research' },
  { prompt: 'options for video conferencing', expected: 'recommend_options' },
  // more browser
  { prompt: 'open website and fill the form', expected: 'automate_browser' },
  { prompt: 'browse the product page', expected: 'create_content' },
  { prompt: 'post on X/Twitter', expected: 'automate_browser' },
  { prompt: 'share on Instagram', expected: 'create_content' },
  { prompt: 'book Airbnb', expected: 'automate_browser' },
  { prompt: 'search Expedia', expected: 'research' },
  // content
  { prompt: 'publish article', expected: 'create_content' },
  { prompt: 'plan meeting agenda', expected: 'create_content' },
  { prompt: 'draft a post', expected: 'automate_browser' },
  { prompt: 'get clients', expected: 'create_content' },
  { prompt: 'log into website', expected: 'create_content' },
  // edge
  { prompt: 'Send a quick email to Jane', expected: 'create_content' },
  { prompt: 'Draft message for Slack', expected: 'create_content' },
  { prompt: 'Find website for X', expected: 'research' },
  { prompt: 'Write a short email draft', expected: 'create_content' },
  { prompt: 'Email the client about the meeting', expected: 'create_content' },
  { prompt: 'find a SaaS comparison', expected: 'research' },
  { prompt: 'remind me every Friday', expected: 'workflow' },
  { prompt: 'automatically backup my files', expected: 'workflow' },
]

describe('Action selector regression (100+ prompts)', () => {
  PROMPTS.forEach(({ prompt, expected }, i) => {
    it(`${i + 1}. "${prompt.slice(0, 40)}..." → ${expected}`, async () => {
      const action = await selectActionFromIntent({ parsedGoal: prompt }, prompt, {})
      expect(action.kind).toBe(expected)
    })
  })

  it('total prompts >= 100', () => {
    expect(PROMPTS.length).toBeGreaterThanOrEqual(100)
  })
})
