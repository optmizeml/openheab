/**
 * OPERATOR LEARNING BRAIN — Skill Compiler
 * Builds robust strategy bundle from learning (target ranking + progress guarantees, no fixed selectors).
 */

import type { LearningBundle } from './learning-extractor'
import type { SkillBundle } from './types'

const TOP_ENTRY_URLS = 10
const TOP_NAV_PATTERNS = 20
const TOP_TARGETS_PER_ACTION = 25
const DEFAULT_RECOVERY_LADDER = [
  'direct_navigation',
  'settings_search',
  'site_search',
  'url_guess',
  'support_contact',
  'time_delayed_recheck',
]

/**
 * Compile learning bundle into skillJson (strategy bundle).
 */
export function compileSkill(learningBundle: LearningBundle): SkillBundle {
  const open = {
    preferred: learningBundle.entryUrls
      .sort((a, b) => (b.confidence ?? 0) - (a.confidence ?? 0))
      .slice(0, TOP_ENTRY_URLS)
      .map((e) => e.url),
    alternates: learningBundle.entryUrls.slice(TOP_ENTRY_URLS, TOP_ENTRY_URLS + 5).map((e) => e.url),
  }

  const route = {
    keywords: [...new Set(learningBundle.navigationPatterns.flatMap((p) => p.clickedTexts))].slice(0, 30),
    sections: learningBundle.navigationPatterns.flatMap((p) => p.hopSequence).filter(Boolean).slice(0, 20),
  }

  const clickTargets = learningBundle.elementTargets.map(({ actionKey, targets }) => ({
    actionKey,
    targets: targets
      .sort((a, b) => (b.rankingConfidence ?? 0) - (a.rankingConfidence ?? 0))
      .slice(0, TOP_TARGETS_PER_ACTION),
  }))

  const verification = {
    requiredIndependenceClasses: learningBundle.verificationProfile.requiredIndependenceClasses as string[],
    timeDelayedRecheckRules: learningBundle.verificationProfile.requiredIndependenceClasses?.includes('time_delayed_recheck')
      ? [{ delayMinutes: 60, recheckType: 'state' }]
      : undefined,
  }

  const recovery = learningBundle.fallbackLadder.length
    ? learningBundle.fallbackLadder.map((s) => ({
        step: s.step,
        successRate: s.succeeded ? 1 : 0,
      }))
    : DEFAULT_RECOVERY_LADDER.map((step) => ({ step, successRate: 0.5 }))

  const safety = {
    reversible: true,
    policyRequiredDecisions: ['support_contact', 'irreversible_action'],
  }

  const accessHints = {
    bestEntryPages: open.preferred.slice(0, 5).map((u) => (u && u.length > 200 ? u.slice(0, 200) : u)),
    safeRefreshActions: ['dashboard', 'billing', 'billing/overview', 'invoices', 'notifications', 'profile'],
    challengeLikelihood: learningBundle.blockersSeen.length > 0 ? 0.3 : 0.1,
  }

  return {
    open,
    route,
    clickTargets,
    formPatterns: [], // no user values stored
    verification,
    recovery,
    safety,
    accessHints,
  }
}
