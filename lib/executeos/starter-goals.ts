/**
 * Curated starter goals: 20 deterministic tasks guaranteed to succeed without external login.
 * Used for first-run experience so the agent never requires connectors on first use.
 */

export type StarterGoalCategory = 'productivity' | 'research' | 'communication_draft' | 'planning' | 'personal_organization'

export interface StarterGoal {
  id: string
  title: string
  description: string
  prompt: string
  category: StarterGoalCategory
}

const STARTER_GOALS: StarterGoal[] = [
  // productivity
  { id: 'summarize-article', title: 'Summarize a long article', description: 'Get a concise summary of any long text or article', prompt: 'Summarize this article in 3–5 bullet points with key takeaways.', category: 'productivity' },
  { id: 'weekly-planner', title: 'Create a weekly planner', description: 'Get a structured weekly plan template', prompt: 'Create a weekly planner template with morning focus, deep work block, and admin time.', category: 'productivity' },
  { id: 'meeting-agenda', title: 'Prepare a meeting agenda', description: 'Structure a productive meeting agenda', prompt: 'Create a meeting agenda for a 30-minute team sync with time slots and topics.', category: 'productivity' },
  { id: 'task-breakdown', title: 'Break down a big task', description: 'Turn a big goal into actionable steps', prompt: 'Break down "launch a small product" into 5–7 concrete steps I can do this week.', category: 'productivity' },
  { id: 'daily-priorities', title: 'Set daily priorities', description: 'Get a clear list of today\'s priorities', prompt: 'Give me 3 priority tasks for today with a short reason for each.', category: 'productivity' },
  // research
  { id: 'research-topic', title: 'Research a topic', description: 'Quick research with key facts and sources', prompt: 'Research best practices for remote team standups and summarize in 5 bullets.', category: 'research' },
  { id: 'compare-products', title: 'Compare products', description: 'Side-by-side comparison of options', prompt: 'Compare Notion vs Confluence for a 10-person team: pricing, features, and best use cases.', category: 'research' },
  { id: 'brainstorm-ideas', title: 'Brainstorm business ideas', description: 'Generate and refine ideas', prompt: 'Brainstorm 5 small business ideas I could start on the side, with one pro and con each.', category: 'research' },
  { id: 'competitor-snapshot', title: 'Competitor snapshot', description: 'Quick overview of competitors', prompt: 'Give me a short competitor snapshot for a productivity app: 3 competitors and how they position themselves.', category: 'research' },
  { id: 'how-to-guide', title: 'How-to guide', description: 'Step-by-step guide for a task', prompt: 'Write a short how-to guide for running an effective 1:1 meeting in 20 minutes.', category: 'research' },
  // communication_draft
  { id: 'follow-up-email', title: 'Write a follow-up email draft', description: 'Draft a professional follow-up email', prompt: 'Draft a short follow-up email after a client meeting to share next steps.', category: 'communication_draft' },
  { id: 'email-template', title: 'Create an email template', description: 'Reusable email template', prompt: 'Create an email template for following up with leads after a demo.', category: 'communication_draft' },
  { id: 'meeting-recap', title: 'Meeting recap draft', description: 'Draft a meeting summary to send', prompt: 'Draft a 4-sentence meeting recap I can send to attendees with action items.', category: 'communication_draft' },
  { id: 'outreach-message', title: 'Outreach message draft', description: 'Draft a cold outreach message', prompt: 'Draft a 3-sentence LinkedIn outreach message to a potential partner.', category: 'communication_draft' },
  { id: 'reply-draft', title: 'Reply draft', description: 'Draft a polite reply', prompt: 'Draft a polite 2-sentence reply declining a meeting invite and suggesting async update instead.', category: 'communication_draft' },
  // planning
  { id: 'trip-outline', title: 'Plan a trip outline', description: 'Travel plan with days and highlights', prompt: 'Create a 3-day trip outline for a city break: one theme per day and 2–3 activities each.', category: 'planning' },
  { id: 'study-schedule', title: 'Create a study schedule', description: 'Weekly study plan', prompt: 'Create a study schedule for learning a new skill: 5 hours per week over 4 weeks with topics.', category: 'planning' },
  { id: 'workout-plan', title: 'Build a workout plan', description: 'Simple weekly workout structure', prompt: 'Build a 3-day-per-week workout plan for strength and cardio with session focus for each day.', category: 'planning' },
  { id: 'project-timeline', title: 'Project timeline', description: 'High-level project timeline', prompt: 'Outline a 4-week project timeline for "launch a landing page" with milestones and deliverables.', category: 'planning' },
  // personal_organization
  { id: 'habit-tracker', title: 'Habit tracker setup', description: 'Simple habit checklist', prompt: 'Give me a simple daily habit tracker template: 5 habits with a one-line reason for each.', category: 'personal_organization' },
]

/**
 * Returns 20 starter goals in deterministic order.
 * All prompts are content/research/planning only — no send email, calendar, or connector actions required.
 */
export function getStarterGoals(): StarterGoal[] {
  return [...STARTER_GOALS]
}

/** Ids of all starter goals; used to treat a run as "starter" (no identity gate). */
export function getStarterGoalIds(): Set<string> {
  return new Set(STARTER_GOALS.map((g) => g.id))
}

/** True if the given prompt exactly matches a starter goal prompt (so we can treat it as starter). */
export function isStarterPrompt(prompt: string): boolean {
  const t = prompt.trim().toLowerCase()
  return STARTER_GOALS.some((g) => g.prompt.trim().toLowerCase() === t)
}
