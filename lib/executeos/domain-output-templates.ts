/**
 * PHASE 6: Domain-Specific Output Templates
 * 
 * Creates domain output templates with "holy sh*t" formatting:
 * - Sales script: opener variants + objections + closes + tone options + 30-sec/2-min versions
 * - Business creation: name, offer, ICP, pricing, landing copy, funnel steps, outreach scripts, first 10 leads plan
 * - Marketing: channel strategy + 7-day content + ads angles + tracking plan
 * - Admin: calendars, docs, follow-ups, checklists, auto-reminders
 * 
 * Each must be instantly usable.
 */

import { RouterOutputCanonical } from './types/canonical'

export interface DomainOutputTemplate {
  domain: string
  format: (userRequest: string, context?: any) => Promise<string>
  sections: string[]
}

/**
 * Get domain-specific output template
 */
export async function getDomainOutputTemplate(
  domain: string,
  userRequest: string,
  routerOutput: RouterOutputCanonical,
  context?: any
): Promise<string> {
  const template = domainTemplates[domain]
  if (!template) {
    // Fallback to generic template
    return generateGenericOutput(userRequest, routerOutput)
  }
  
  return await template.format(userRequest, { ...context, routerOutput })
}

/**
 * Domain-specific templates
 */
const domainTemplates: Record<string, DomainOutputTemplate> = {
  sales: {
    domain: 'sales',
    sections: ['opener_variants', 'objections', 'closes', 'tone_options', 'versions'],
    format: async (userRequest: string, context?: any) => {
      return `# Sales Script: ${extractProductName(userRequest)}

## 🎯 Quick Opener Variants (30 seconds)

**Opener 1 (Direct):**
"Hi [Name], I help [ICP] [achieve outcome]. I noticed [specific trigger]. Quick question: [pain point question]?"

**Opener 2 (Value-first):**
"Hi [Name], I saw [specific observation]. I've helped [similar companies] [result]. Would a 2-minute conversation make sense?"

**Opener 3 (Curiosity):**
"Hi [Name], quick question: [thought-provoking question related to their business]?"

## 🛡️ Objection Handling

**"Not interested"**
→ "Totally get it. Out of curiosity, what would need to change for this to be interesting?"

**"Too expensive"**
→ "What would ROI need to look like for this to make sense?"

**"We already have a solution"**
→ "What's working well? What would make you switch?"

**"Send me info"**
→ "Happy to. What specific info would be most helpful?"

## 🎬 Closes

**Soft Close:**
"Does [outcome] sound like something worth exploring?"

**Direct Close:**
"When would be a good time for a 15-minute call?"

**Assumptive Close:**
"I'm thinking [day/time] works. Does that work for you?"

## 🎨 Tone Options

**Professional:** Direct, data-driven, respectful
**Friendly:** Conversational, warm, relationship-focused
**Urgent:** Time-sensitive, scarcity-driven, action-oriented

## ⏱️ Versions

**30-second pitch:**
"[Product] helps [ICP] [achieve outcome] by [unique value prop]. Results: [proof point]."

**2-minute pitch:**
"[Product] solves [problem] for [ICP]. Here's how: [3 key benefits]. We've helped [proof]. Next step: [CTA]."
`
    },
  },
  
  business_creation: {
    domain: 'business_creation',
    sections: ['name', 'offer', 'icp', 'pricing', 'landing_copy', 'funnel_steps', 'outreach_scripts', 'first_10_leads'],
    format: async (userRequest: string, context?: any) => {
      const businessIdea = extractBusinessIdea(userRequest)
      return `# Business Creation Plan: ${businessIdea}

## 🏷️ Business Name
**Options:**
1. [Name Option 1] - [Why it works]
2. [Name Option 2] - [Why it works]
3. [Name Option 3] - [Why it works]

## 💰 Offer
**Core Offer:** [What you're selling]
**Price Point:** $[X] (or [pricing model])
**Value Prop:** [Unique value proposition]
**Differentiator:** [What makes this different]

## 🎯 Ideal Customer Profile (ICP)
**Who:** [Demographics]
**Pain Point:** [Main problem]
**Desired Outcome:** [What they want]
**Where They Hang Out:** [Channels]

## 💵 Pricing Strategy
**Tier 1:** $[X] - [What's included]
**Tier 2:** $[Y] - [What's included]
**Tier 3:** $[Z] - [What's included]

## 📄 Landing Page Copy

**Headline:** [Compelling headline]
**Subheadline:** [Supporting statement]
**Body:** [Value prop + proof + CTA]
**CTA Button:** [Action-oriented button text]

## 🎢 Funnel Steps
1. **Awareness:** [How they find you]
2. **Interest:** [What captures attention]
3. **Consideration:** [How they evaluate]
4. **Purchase:** [How they buy]
5. **Retention:** [How you keep them]

## 📧 Outreach Scripts

**Email 1 (Cold):**
Subject: [Subject line]
Body: [Email body]

**Email 2 (Follow-up):**
Subject: [Subject line]
Body: [Email body]

**LinkedIn Message:**
[LinkedIn message template]

## 🎯 First 10 Leads Plan
1. [Lead 1] - [How to reach] - [Message]
2. [Lead 2] - [How to reach] - [Message]
... (continue for 10 leads)
`
    },
  },
  
  marketing: {
    domain: 'marketing',
    sections: ['channel_strategy', '7_day_content', 'ads_angles', 'tracking_plan'],
    format: async (userRequest: string, context?: any) => {
      return `# Marketing Strategy

## 📊 Channel Strategy

**Primary Channel:** [Channel 1]
- Why: [Reason]
- Budget: $[X]/month
- Goal: [Metric]

**Secondary Channel:** [Channel 2]
- Why: [Reason]
- Budget: $[Y]/month
- Goal: [Metric]

**Tertiary Channel:** [Channel 3]
- Why: [Reason]
- Budget: $[Z]/month
- Goal: [Metric]

## 📅 7-Day Content Plan

**Day 1 (Monday):**
- Platform: [Platform]
- Format: [Format]
- Topic: [Topic]
- CTA: [Call to action]

**Day 2 (Tuesday):**
- Platform: [Platform]
- Format: [Format]
- Topic: [Topic]
- CTA: [Call to action]

... (continue for 7 days)

## 🎯 Ads Angles

**Angle 1:** [Pain point angle]
- Headline: [Headline]
- Body: [Body copy]
- CTA: [CTA]

**Angle 2:** [Benefit angle]
- Headline: [Headline]
- Body: [Body copy]
- CTA: [CTA]

**Angle 3:** [Social proof angle]
- Headline: [Headline]
- Body: [Body copy]
- CTA: [CTA]

## 📈 Tracking Plan

**KPIs:**
- [Metric 1]: [Target]
- [Metric 2]: [Target]
- [Metric 3]: [Target]

**Tools:**
- Analytics: [Tool]
- Attribution: [Tool]
- A/B Testing: [Tool]
`
    },
  },
  
  admin: {
    domain: 'admin',
    sections: ['calendars', 'docs', 'follow_ups', 'checklists', 'auto_reminders'],
    format: async (userRequest: string, context?: any) => {
      return `# Administrative Plan

## 📅 Calendar Setup

**Recurring Events:**
- [Event 1]: [Frequency] - [Time]
- [Event 2]: [Frequency] - [Time]

**One-time Events:**
- [Event 1]: [Date/Time]
- [Event 2]: [Date/Time]

## 📄 Document Templates

**Template 1:** [Name]
- Purpose: [Purpose]
- Sections: [Sections]

**Template 2:** [Name]
- Purpose: [Purpose]
- Sections: [Sections]

## 🔔 Follow-up Schedule

**Immediate (Today):**
- [Task 1]
- [Task 2]

**This Week:**
- [Task 1]
- [Task 2]

**This Month:**
- [Task 1]
- [Task 2]

## ✅ Checklists

**Daily Checklist:**
- [ ] [Task 1]
- [ ] [Task 2]
- [ ] [Task 3]

**Weekly Checklist:**
- [ ] [Task 1]
- [ ] [Task 2]
- [ ] [Task 3]

## ⏰ Auto-Reminders

**Reminder 1:** [What] - [When] - [How]
**Reminder 2:** [What] - [When] - [How]
`
    },
  },
}

/**
 * Generate generic output (fallback)
 */
async function generateGenericOutput(
  userRequest: string,
  routerOutput: RouterOutputCanonical
): Promise<string> {
  return `# Response

${userRequest}

[Generated content based on request]`
}

/**
 * Extract product name from request
 */
function extractProductName(request: string): string {
  // Simple extraction - can be enhanced
  const match = request.match(/(?:for|about|on)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/i)
  return match ? match[1] : 'Product'
}

/**
 * Extract business idea from request
 */
function extractBusinessIdea(request: string): string {
  // Simple extraction - can be enhanced
  const match = request.match(/(?:build|create|start)\s+(?:a|an)?\s*(.+?)(?:\s+(?:around|for|about))?/i)
  return match ? match[1] : 'Business'
}
