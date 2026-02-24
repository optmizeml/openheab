/**
 * AUTONOMOUS OPERATOR CORE — Shared types
 * Responsibility Loop: Responsibility → Attempts → Verification → Monitoring → Recovery → Maintained Reality
 */

// ========== LAYER 1 — ACCESS ENGINE ==========
export type LoginStrategyType = 'password' | 'magic_link' | 'otp' | 'oauth' | 'recovery' | 'step_up'

export interface DomainAccessProfile {
  id: string
  userId: string
  domain: string
  authFamilyKey?: string
  relatedDomains: string[]
  loginMethodsSeen: string[]
  knownEntryPoints: string[]
  sessionValidityPattern: Record<string, unknown>
  mfaTypesSeen: string[]
  lastSuccessStrategyId?: string
  failurePatterns: unknown[]
  createdAt: Date
  updatedAt: Date
}

export interface SessionVault {
  id: string
  userId: string
  domain: string
  fingerprint: string
  lastValidatedAt: Date
  expiryEstimate?: Date
  createdAt: Date
  updatedAt: Date
}

export interface LoginStrategy {
  id: string
  domainAccessProfileId: string
  strategyType: LoginStrategyType
  steps: unknown[]
  successRate: number
  lastUsed?: Date
  createdAt: Date
  updatedAt: Date
}

export type ChallengeType =
  | 'email_code'
  | 'sms_otp'
  | 'authenticator'
  | 'confirmation_prompt'
  | 'captcha'
  | 'unusual_activity'

// ========== LAYER 2 — ACTION ENGINE ==========
export type ActionStrategyType =
  | 'direct_navigation'
  | 'settings_search'
  | 'site_search'
  | 'url_guess'
  | 'historical_path'
  | 'support_contact'

export interface ElementTarget {
  visualLabel?: string
  surroundingText?: string
  relativePosition?: Record<string, unknown>
  historicalMatch?: string
  rolePrediction?: string
  rankingConfidence: number
}

export interface ActionStrategy {
  type: ActionStrategyType
  steps: unknown[]
  priority?: number
}

export type ProgressSignalType = 'url_match' | 'section_detected' | 'element_confidence' | 'confirmation_token'

export interface ProgressSignal {
  type: ProgressSignalType
  value: unknown
  at: string
}

export interface ActionPlan {
  id: string
  runId: string
  goalId?: string
  responsibilityId?: string
  persistentCaseId?: string
  goal: string
  expectedStateChange: Record<string, unknown>
  reversible: boolean
  strategies: ActionStrategy[]
  verificationMethods: string[]
  fallbackTree: unknown[]
  progressSignals: ProgressSignal[]
  maxHops: number
  createdAt: Date
  updatedAt: Date
}

// ========== LAYER 3 — VERIFICATION ENGINE ==========
export type VerificationSourceType =
  | 'interface_state'
  | 'confirmation_message'
  | 'email_received'
  | 'future_state_check'
  | 'counterparty_ack'
  | 'document_proof'

export type VerificationOutcome = 'confirmed' | 'uncertain' | 'disputed'

export interface VerificationSource {
  sourceType: VerificationSourceType
  value: Record<string, unknown>
  agrees: boolean
}

export interface VerificationReport {
  id: string
  runId: string
  responsibilityId?: string
  persistentCaseId?: string
  outcome: VerificationOutcome
  sourcesAgreed: number
  createdAt: Date
}

// ========== LAYER 4 — RECOVERY ENGINE ==========
export type PersistentCaseStatus = 'open' | 'attempting' | 'verifying' | 'maintained' | 'escalated' | 'closed'
export type CaseAttemptOutcome = 'progress' | 'no_progress' | 'blocked' | 'error'
export type EscalationType =
  | 'retry_immediate'
  | 'retry_delayed'
  | 'alternate_path'
  | 'support_contact'
  | 'scheduled_recheck'
  | 'future_event_verification'

export interface PersistentCase {
  id: string
  responsibilityId?: string
  goalId?: string
  runId?: string
  targetState: Record<string, unknown>
  currentState: Record<string, unknown>
  status: PersistentCaseStatus
  nextRetryAt?: Date
  confidence: number
  lastAttemptId?: string
  createdAt: Date
  updatedAt: Date
}

export interface CaseAttempt {
  id: string
  persistentCaseId: string
  runId?: string
  strategyUsed: string
  outcome: CaseAttemptOutcome
  details: Record<string, unknown>
  createdAt: Date
}

export interface CaseEscalation {
  id: string
  persistentCaseId: string
  escalationType: EscalationType
  scheduledAt: Date
  executedAt?: Date
  createdAt: Date
}

// ========== OPERATOR LEARNING BRAIN — SKILLS ==========
export type OperatorSkillScope = 'user' | 'org' | 'global'
export type OperatorSkillStatus = 'active' | 'shadow' | 'disabled' | 'degraded'

export interface OperatorSkill {
  id: string
  userId?: string
  scope: OperatorSkillScope
  authFamilyKey: string
  domainFingerprint: string
  goalType: string
  version: number
  status: OperatorSkillStatus
  reliabilityScore: number
  sampleSize: number
  lastUsedAt?: Date
  skillJson: SkillBundle
  createdAt: Date
  updatedAt: Date
}

export interface SkillBundle {
  open?: { preferred: string[]; alternates: string[] }
  route?: { keywords: string[]; sections: string[] }
  clickTargets?: Array<{ actionKey: string; targets: ElementTarget[] }>
  formPatterns?: Array<{ labelPattern: string; valuePattern?: string }>
  verification?: { requiredIndependenceClasses: string[]; timeDelayedRecheckRules?: unknown[] }
  recovery?: Array<{ step: string; successRate?: number }>
  safety?: { reversible: boolean; policyRequiredDecisions?: string[] }
  accessHints?: {
    bestEntryPages?: string[]
    safeRefreshActions?: string[]
    challengeLikelihood?: number
  }
}

export type SkillRunResult = 'success' | 'failed' | 'blocked'

export interface SkillRun {
  id: string
  skillId: string
  runId: string
  result: SkillRunResult
  usedFallback: boolean
  verifyClassCount: number
  durationMs?: number
  errorCode?: string
  createdAt: Date
}

export interface SkillRegression {
  id: string
  skillId: string
  detectedAt: Date
  reason: string
  rollbackToVersion?: number
  notes?: string
  createdAt: Date
}

// ========== ZERO-TOUCH IDENTITY & ACCESS CONTINUITY ==========
export type TrustLevel = 'new' | 'warming' | 'trusted' | 'critical'
export type RiskState = 'healthy' | 'aging' | 'fragile' | 'broken' | 'reconnect_required'
export type ChallengeTypeExtended = 'totp' | 'email_code' | 'push_approval' | 'security_question' | 'captcha_visual' | 'captcha_interactive'
export type RecoveryAttemptType = 'silent_renewal' | 'alternate_entry' | 'delayed_retry' | 'user_notify' | 'guided_reconnect'

export interface IdentityPresence {
  id: string
  userId: string
  authFamilyKey: string
  primaryDomain: string
  trustLevel: TrustLevel
  lastValidatedAt: Date
  lastChallengeAt?: Date
  continuityScore: number
  expectedReauthWindowHours?: number
  riskState: RiskState
  createdAt: Date
  updatedAt: Date
}

export interface DeviceFingerprint {
  id: string
  presenceId: string
  fingerprintHash: string
  acceptedByService: boolean
  lastSeenAt: Date
  challengeRate: number
  trustScore: number
  createdAt: Date
  updatedAt: Date
}

export interface DelegatedAuthenticator {
  id: string
  presenceId: string
  challengeType: ChallengeTypeExtended
  encryptedToken: Buffer
  expiresAt: Date
  usedAt?: Date
  createdAt: Date
}

export interface ChallengePattern {
  id: string
  domain: string
  action: string
  challengeFrequency: number
  triggerSignals: Record<string, unknown>
  lastTriggeredAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface SessionRenewalSchedule {
  id: string
  presenceId: string
  nextRenewalAt: Date
  renewalWindowStart: Date
  renewalWindowEnd: Date
  lastRenewedAt?: Date
  renewalCount: number
  createdAt: Date
  updatedAt: Date
}

export interface AccessRecoveryAttempt {
  id: string
  presenceId: string
  escalationLevel: number
  attemptType: RecoveryAttemptType
  succeeded?: boolean
  errorCode?: string
  attemptedAt: Date
  createdAt: Date
}

// ========== UNIVERSAL LOGIN ORCHESTRATION ==========
export type AuthSurfaceType = 'direct_login' | 'sso' | 'magic_link' | 'oauth' | 'workspace_selector'
export type AuthFamilyRelationType = 'provider' | 'customer_portal' | 'workspace'

export interface AuthSurface {
  id: string
  authFamilyKey: string
  domainFingerprint: string
  surfaceType: AuthSurfaceType
  confidence: number
  lastSeenAt: Date
  createdAt: Date
  updatedAt: Date
}

export interface AuthEntryPoint {
  id: string
  authSurfaceId: string
  urlHint?: string
  pathHint: string
  labelHints: string[]
  methodHints: string[]
  successRate: number
  lastUsedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface AuthFamilyGraph {
  id: string
  authFamilyKey: string
  relatedDomainFingerprint: string
  relationType: AuthFamilyRelationType
  confidence: number
  createdAt: Date
  updatedAt: Date
}

export interface WorkspaceSelection {
  id: string
  authSurfaceId: string
  userId: string
  workspaceId: string
  workspaceName?: string
  selectedAt: Date
  createdAt: Date
}

// ========== UNIVERSAL PORTAL INTELLIGENCE LAYER (UPIL) ==========
export type SiteCategory = 'billing_portal' | 'saas_dashboard' | 'ecommerce' | 'government' | 'utility' | 'banking_like'
export type BlockerType = 'captcha' | 'login_loop' | 'modal' | 'workspace' | 'timeout'

export interface PortalBlueprint {
  id: string
  authFamilyKey: string
  domainFingerprint: string
  siteCategory: SiteCategory
  confidenceScore: number
  reliabilityScore: number
  sampleSize: number
  version: number
  previousVersionId?: string
  lastValidatedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface PortalRoute {
  id: string
  blueprintId: string
  goalType: string
  routeSignatureHash: string
  navPatternsJson: unknown[]
  landmarkSequenceJson: unknown[]
  successRate: number
  avgSteps?: number
  lastUsedAt?: Date
  createdAt: Date
  updatedAt: Date
}

export interface PortalVerifier {
  id: string
  blueprintId: string
  goalType: string
  independenceClassesJson: string[]
  signalsJson: unknown[]
  reliabilityScore: number
  createdAt: Date
  updatedAt: Date
}

export interface PortalRecoveryPattern {
  id: string
  blueprintId: string
  blockerType: BlockerType
  resolutionStrategyJson: Record<string, unknown>
  successRate: number
  sampleCount: number
  createdAt: Date
  updatedAt: Date
}

export interface PortalCapabilities {
  id: string
  blueprintId: string
  supportedGoalsJson: string[]
  createdAt: Date
  updatedAt: Date
}

export interface CoverageStats {
  id: string
  totalDomainsSeen: number
  totalDomainsOperable: number
  avgAttemptsToSuccess?: number
  zeroTouchSuccessRate?: number
  lastUpdatedAt: Date
  createdAt: Date
}
