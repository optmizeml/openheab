/**
 * Intelligence Modes
 * 
 * Four strictly separated intelligence modes:
 * 1. THINK - Cognitive Mode (ChatGPT parity)
 * 2. EXPLORE - Exploratory Mode (Manus parity)
 * 3. PREPARE - Planning Mode
 * 4. EXECUTE - Operator Mode
 */

export type IntelligenceMode = 'THINK' | 'EXPLORE' | 'PREPARE' | 'EXECUTE'

export interface ModeCharacteristics {
  mode: IntelligenceMode
  allowsExecution: boolean
  allowsPlanning: boolean
  allowsExploration: boolean
  streaming: boolean
  requiresApproval: boolean
  proofRequired: boolean
}

export const MODE_CHARACTERISTICS: Record<IntelligenceMode, ModeCharacteristics> = {
  THINK: {
    mode: 'THINK',
    allowsExecution: false,
    allowsPlanning: false,
    allowsExploration: false,
    streaming: true,
    requiresApproval: false,
    proofRequired: false,
  },
  EXPLORE: {
    mode: 'EXPLORE',
    allowsExecution: false,
    allowsPlanning: false,
    allowsExploration: true,
    streaming: true,
    requiresApproval: false,
    proofRequired: false,
  },
  PREPARE: {
    mode: 'PREPARE',
    allowsExecution: false,
    allowsPlanning: true,
    allowsExploration: false,
    streaming: true,
    requiresApproval: false,
    proofRequired: false,
  },
  EXECUTE: {
    mode: 'EXECUTE',
    allowsExecution: true,
    allowsPlanning: true,
    allowsExploration: false,
    streaming: false,
    requiresApproval: true,
    proofRequired: true,
  },
}

/**
 * THINK Mode - Pure Cognition
 * 
 * ChatGPT parity:
 * - Writing, reasoning, ideation
 * - Scripts, explanations, brainstorming
 * - Philosophy, creative work
 * - Abstract problem solving
 */
export interface ThinkModeConfig {
  temperature: number // Higher for creativity
  maxTokens: number
  streaming: boolean
  tone?: 'professional' | 'casual' | 'persuasive' | 'educational'
  audience?: string
  style?: 'concise' | 'detailed' | 'narrative'
}

export const DEFAULT_THINK_CONFIG: ThinkModeConfig = {
  temperature: 0.8, // Higher creativity
  maxTokens: 4000,
  streaming: true,
  tone: 'professional',
  style: 'detailed',
}

/**
 * EXPLORE Mode - Exploratory Cognition
 * 
 * Manus parity:
 * - Open-ended research
 * - Browsing + synthesis
 * - Multi-source comparison
 * - Hypothesis generation
 */
export interface ExploreModeConfig {
  maxSources: number
  requireCitations: boolean
  allowHypothesis: boolean
  depth: 'shallow' | 'medium' | 'deep'
  synthesis: boolean
}

export const DEFAULT_EXPLORE_CONFIG: ExploreModeConfig = {
  maxSources: 10,
  requireCitations: true,
  allowHypothesis: true,
  depth: 'medium',
  synthesis: true,
}

/**
 * PREPARE Mode - Planning
 * 
 * Transforms cognition into clear plans:
 * - Step breakdowns
 * - Strategies
 * - Workflows
 * - Drafts for future execution
 */
export interface PrepareModeConfig {
  includeRisks: boolean
  requireClarification: boolean
  detailLevel: 'high' | 'medium' | 'low'
  includeTimeline: boolean
}

export const DEFAULT_PREPARE_CONFIG: PrepareModeConfig = {
  includeRisks: true,
  requireClarification: true,
  detailLevel: 'high',
  includeTimeline: true,
}

/**
 * EXECUTE Mode - Real-World Action
 * 
 * Operator mode:
 * - Connectors
 * - Browser operator
 * - APIs
 * - Posting, sending, scheduling
 */
export interface ExecuteModeConfig {
  requireExplicitConsent: boolean
  approvalForIrreversible: boolean
  proofBundleRequired: boolean
  idempotencyEnforced: boolean
  respectStopAll: boolean
}

export const DEFAULT_EXECUTE_CONFIG: ExecuteModeConfig = {
  requireExplicitConsent: true,
  approvalForIrreversible: true,
  proofBundleRequired: true,
  idempotencyEnforced: true,
  respectStopAll: true,
}

/**
 * Get mode characteristics
 */
export function getModeCharacteristics(mode: IntelligenceMode): ModeCharacteristics {
  return MODE_CHARACTERISTICS[mode]
}

/**
 * Validate mode allows action
 */
export function modeAllowsExecution(mode: IntelligenceMode): boolean {
  return MODE_CHARACTERISTICS[mode].allowsExecution
}

/**
 * Validate mode allows planning
 */
export function modeAllowsPlanning(mode: IntelligenceMode): boolean {
  return MODE_CHARACTERISTICS[mode].allowsPlanning
}

/**
 * Validate mode allows exploration
 */
export function modeAllowsExploration(mode: IntelligenceMode): boolean {
  return MODE_CHARACTERISTICS[mode].allowsExploration
}
