/**
 * Universal Web Skill Library
 * Composable skills: login, search, fillForm, checkout, upload, scrape.
 * Each skill returns proof anchors (screenshots, URLs, extracted IDs).
 */

import type { SkillDefinition, SkillProofAnchor, SkillResult } from './types'

export * from './types'
export { skillRecorder } from './skill-recorder'
export { runSkill } from './runner'
export type { SkillPageAdapter, SkillRunParams, SkillRunContext, SkillRunOptions } from './runner'

export const SKILL_DEFINITIONS: Record<string, SkillDefinition> = {
  login: {
    id: 'login',
    name: 'Login',
    description: 'Authenticate on a web page (form fill + submit)',
    domainHint: 'auth',
    proofPoints: ['final URL after login', 'screenshot of dashboard'],
  },
  search: {
    id: 'search',
    name: 'Search',
    description: 'Run a search query and capture results',
    domainHint: 'search',
    proofPoints: ['results URL', 'screenshot of results'],
  },
  fillForm: {
    id: 'fillForm',
    name: 'Fill form',
    description: 'Fill and optionally submit a form',
    domainHint: 'forms',
    proofPoints: ['form submission URL', 'screenshot', 'submitted field count'],
  },
  checkout: {
    id: 'checkout',
    name: 'Checkout',
    description: 'Complete checkout flow (cart → payment)',
    domainHint: 'ecommerce',
    proofPoints: ['order confirmation URL', 'order ID', 'screenshot'],
  },
  upload: {
    id: 'upload',
    name: 'Upload',
    description: 'Upload file(s) to a target',
    domainHint: 'upload',
    proofPoints: ['upload confirmation URL', 'file name(s)', 'screenshot'],
  },
  scrape: {
    id: 'scrape',
    name: 'Scrape',
    description: 'Extract structured data from a page (no illegal/copyright)',
    domainHint: 'data',
    proofPoints: ['source URL', 'extracted record count'],
  },
}

/**
 * Build a proof anchor list from a skill run (used by browser operator).
 */
export function buildSkillProofAnchors(
  url?: string,
  screenshot?: string,
  extractedId?: string,
  receipt?: Record<string, unknown>
): SkillProofAnchor[] {
  const anchors: SkillProofAnchor[] = []
  if (url) anchors.push({ type: 'url', value: url, label: 'URL' })
  if (screenshot) anchors.push({ type: 'screenshot', value: screenshot, label: 'Screenshot' })
  if (extractedId) anchors.push({ type: 'id', value: extractedId, label: 'ID' })
  if (receipt && Object.keys(receipt).length) anchors.push({ type: 'receipt', value: JSON.stringify(receipt), label: 'Receipt' })
  return anchors
}
