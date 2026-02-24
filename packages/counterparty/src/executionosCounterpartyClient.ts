/**
 * ExecutionOS Counterparty SDK — TypeScript client for CAL
 * Outcome-level only; signed requests; idempotent; clear dev experience.
 */

export type SubjectType =
  | 'invoice'
  | 'subscription'
  | 'refund'
  | 'contract'
  | 'account_status'
  | 'service_access'

export type IntendedAction =
  | 'pay'
  | 'renew'
  | 'grant_access'
  | 'close_ticket'
  | 'cancel'
  | 'refund'
  | 'approve'

export type AuthorityDecision = 'allow' | 'deny' | 'review'

export interface PreCheckResult {
  intent_id: string
  decision: AuthorityDecision
  risk_level: string
  confidence: number
  reason_code: string
  reason?: string
}

export interface CheckResult {
  decision: AuthorityDecision
  risk_level: string
  confidence: number
  reason_code: string
  reason?: string
}

export interface ExecutionOSCounterpartyClientOptions {
  baseUrl: string
  apiKey: string
  webhookSecret?: string
  orgId?: string
}

export class ExecutionOSCounterpartyClient {
  private baseUrl: string
  private apiKey: string
  private webhookSecret?: string
  private orgId?: string

  constructor(options: ExecutionOSCounterpartyClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '')
    this.apiKey = options.apiKey
    this.webhookSecret = options.webhookSecret
    this.orgId = options.orgId
  }

  private async request<T>(
    path: string,
    opts: { method?: string; body?: Record<string, unknown> } = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`
    const res = await fetch(url, {
      method: opts.method ?? 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    })
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`ExecutionOS API ${res.status}: ${err}`)
    }
    return res.json() as Promise<T>
  }

  /**
   * Pre-check before proceeding (records intent, returns decision).
   */
  async preCheck(params: {
    externalSystem: string
    intendedAction: IntendedAction
    subjectType: SubjectType
    subjectFingerprint: string
    orgId?: string
  }): Promise<PreCheckResult> {
    return this.request<PreCheckResult>('/api/authority/pre-check', {
      body: {
        external_system: params.externalSystem,
        intended_action: params.intendedAction,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        organization_id: params.orgId ?? this.orgId,
      },
    })
  }

  /**
   * Check only (no intent record). Use for inline gate.
   */
  async check(params: {
    intendedAction: IntendedAction
    subjectType: SubjectType
    subjectFingerprint: string
    orgId?: string
    externalSystem?: string
  }): Promise<CheckResult> {
    const out = await this.request<CheckResult>('/api/authority/check', {
      body: {
        intended_action: params.intendedAction,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        organization_id: params.orgId ?? this.orgId,
        external_system: params.externalSystem ?? 'sdk',
      },
    })
    return out
  }

  /**
   * Verify a reliance/attestation token (public endpoint).
   */
  async verifyRelianceToken(token: string): Promise<{ valid: boolean; payload?: Record<string, unknown> }> {
    const res = await fetch(`${this.baseUrl}/api/reliance/verify-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    const data = await res.json()
    return { valid: res.ok && !!data.valid, payload: data.payload }
  }

  /**
   * Register workflow requirements.
   */
  async registerWorkflow(params: {
    system: string
    workflowName: string
    requiredAttestationTypes?: string[]
    minimumTrustTier?: number
    behaviorWithoutVerification?: 'manual_review' | 'reject' | 'delay'
  }): Promise<{ workflow_id: string }> {
    return this.request('/api/reliance/workflow-requirements', {
      body: {
        system: params.system,
        workflow_name: params.workflowName,
        required_attestation_types: params.requiredAttestationTypes,
        minimum_trust_tier: params.minimumTrustTier,
        behavior_without_verification: params.behaviorWithoutVerification,
      },
    })
  }

  /**
   * Fetch workflow requirements for a workflow.
   */
  async fetchWorkflowRequirements(workflow: string): Promise<{
    workflow_id: string
    minimum_confidence?: number
    required_attestation_types?: string[]
    behavior_without_verification?: string
  }> {
    return this.request(`/api/reliance/workflow-requirements/${encodeURIComponent(workflow)}`, {
      method: 'GET',
    })
  }

  /** NPE: Requirement state (from workflow-requirements + headers). Gate mode required when X-ExecutionOS-Gate-Mode = true. */
  async getRequirementState(params: {
    system: string
    workflow: string
    orgId?: string
  }): Promise<{
    workflow: unknown
    requirementState: {
      recommended: boolean
      required: boolean
      gateMode: boolean
      risk: string
      reasonCodes: string[]
      computedAt: string
    }
  }> {
    const slug = `${params.system}/${params.workflow}`
    const url = `${this.baseUrl}/api/reliance/workflow-requirements/${encodeURIComponent(slug)}${params.orgId ? `?org=${encodeURIComponent(params.orgId)}` : ''}`
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${this.apiKey}` },
    })
    const data = await res.json()
    const requirementState = data.requirementState ?? {
      recommended: res.headers.get('X-ExecutionOS-Recommended') === 'true',
      required: res.headers.get('X-ExecutionOS-Required') === 'true',
      gateMode: res.headers.get('X-ExecutionOS-Gate-Mode') === 'true',
      risk: res.headers.get('X-ExecutionOS-Risk') ?? 'medium',
      reasonCodes: (res.headers.get('X-ExecutionOS-Reason-Codes') ?? '').split(',').filter(Boolean),
      computedAt: new Date().toISOString(),
    }
    return { workflow: data.workflow, requirementState }
  }

  /** Gate mode required when X-ExecutionOS-Gate-Mode = true. Use this to switch to authorize + token path. */
  shouldUseGateMode(requirementState: { gateMode?: boolean }): boolean {
    return requirementState.gateMode === true
  }

  /**
   * Authorize execution (Transaction Gate). Call before executing when gate mode is required.
   * Returns token if decision is allow; otherwise throws or returns no token.
   */
  async authorizeExecution(params: {
    system: string
    workflow: string
    orgId?: string
    subjectType: SubjectType
    subjectFingerprint: string
    intendedAction: IntendedAction
  }): Promise<{ decision: AuthorityDecision; token?: string; expiresAt?: string; confidence: number }> {
    const res = await fetch(`${this.baseUrl}/api/authority/authorize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        external_system: params.system,
        workflow_name: params.workflow,
        intended_action: params.intendedAction,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        organization_id: params.orgId ?? this.orgId,
      }),
    })
    const data = await res.json()
    if (res.status === 403) throw new Error(data.reason ?? data.error ?? 'Authorize denied')
    if (res.status === 202) return { decision: 'review', confidence: data.confidence ?? 0 }
    return {
      decision: data.decision ?? 'allow',
      token: data.token,
      expiresAt: data.expiresAt,
      confidence: data.confidence ?? 0,
    }
  }

  /**
   * Compute operational cost (placeholder; can call internal metric).
   */
  async computeOperationalCost(params: { system: string; workflow: string }): Promise<{
    estimated_manual_reviews_saved?: number
    estimated_disputes_prevented?: number
  }> {
    const res = await fetch(
      `${this.baseUrl}/api/org/${params.system}/deliveries?limit=1`,
      { headers: { Authorization: `Bearer ${this.apiKey}` } }
    )
    if (!res.ok) return {}
    return {}
  }

  /**
   * Bilateral handshake between two orgs.
   */
  async handshake(params: {
    orgA: string
    orgB: string
    relationshipType?: 'vendor' | 'customer' | 'partner' | 'platform'
    trustMode?: 'observe' | 'assist' | 'enforce'
    subjectType?: SubjectType
    subjectFingerprint?: string
  }): Promise<{
    link_id: string
    org_a_id: string
    org_b_id: string
    relationship_type: string
    trust_mode: string
    shared_subjects: unknown[]
  }> {
    return this.request('/api/bilateral/handshake', {
      body: {
        org_a: params.orgA,
        org_b: params.orgB,
        relationship_type: params.relationshipType,
        trust_mode: params.trustMode,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
      },
    })
  }

  /**
   * Subscribe to state changes (webhook).
   */
  async subscribe(params: {
    callbackUrl: string
    subjectType: SubjectType
    minimumConfidence?: number
    systemName?: string
  }): Promise<{ subscription_id: string }> {
    return this.request('/api/reliance/subscribe', {
      body: {
        callback_url: params.callbackUrl,
        subject_type: params.subjectType,
        minimum_confidence: params.minimumConfidence ?? 0.7,
        system_name: params.systemName,
      },
    })
  }

  /**
   * Verify attestation by ID (public).
   */
  async verifyAttestation(attestationId: string): Promise<{ valid: boolean; state?: string }> {
    const res = await fetch(
      `${this.baseUrl}/api/reliance/attestations/${encodeURIComponent(attestationId)}/verify`,
      { method: 'GET' }
    )
    const data = await res.json()
    return { valid: res.ok, state: data.state }
  }

  /**
   * Verify token (public).
   */
  async verifyToken(token: string): Promise<{ valid: boolean; payload?: Record<string, unknown> }> {
    return this.verifyRelianceToken(token)
  }

  /**
   * VNEL — Delegate execution to ExecutionOS. System sends intent; ExecutionOS becomes executor of record.
   * Automatically: send intent, return tracking_id when accepted. Use waitForDelegationCompletion to poll until done.
   * When delegation_mode is on, pre-check is not required; authority is assumed via delegation.
   */
  async delegateExecution(params: {
    system: string
    workflow: string
    subjectType: SubjectType
    subjectFingerprint: string
    intendedAction: IntendedAction
    orgId?: string
    metadata?: Record<string, unknown>
  }): Promise<
    | { accepted: true; tracking_id: string }
    | { pending: true }
    | { denied: true; reason_code?: string }
  > {
    const res = await fetch(`${this.baseUrl}/api/delegate/execute`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        external_system: params.system,
        workflow_name: params.workflow,
        subject_type: params.subjectType,
        subject_fingerprint: params.subjectFingerprint,
        intended_action: params.intendedAction,
        organization_id: params.orgId ?? this.orgId,
        metadata: params.metadata,
      }),
    })
    const data = await res.json()
    if (data.accepted && data.tracking_id) return { accepted: true, tracking_id: data.tracking_id }
    if (data.pending) return { pending: true }
    return { denied: true, reason_code: data.reason_code }
  }

  /**
   * LICL — Get liability status. Systems can display "Protected by ExecutionOS" when protected is true.
   */
  async getLiabilityStatus(params?: { orgId?: string }): Promise<{
    protected: boolean
    coverageAmount: number
    policyVersion: string
    reason: string
  }> {
    const url = `${this.baseUrl}/api/reliance/liability-status${params?.orgId ? `?org=${encodeURIComponent(params.orgId)}` : ''}`
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${this.apiKey}` },
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error ?? data.message ?? 'Liability status failed')
    return {
      protected: !!data.protected,
      coverageAmount: Number(data.coverageAmount ?? 0),
      policyVersion: String(data.policyVersion ?? ''),
      reason: String(data.reason ?? ''),
    }
  }

  /**
   * Poll delegation status until completed or failed. Resolves when status is completed/failed or timeout.
   */
  async waitForDelegationCompletion(
    trackingId: string,
    options?: { pollIntervalMs?: number; timeoutMs?: number }
  ): Promise<{ status: string; final_state?: string; completed_at?: string }> {
    const pollIntervalMs = options?.pollIntervalMs ?? 2000
    const timeoutMs = options?.timeoutMs ?? 120000
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const res = await fetch(
        `${this.baseUrl}/api/delegate/status/${encodeURIComponent(trackingId)}`,
        { headers: { Authorization: `Bearer ${this.apiKey}` } }
      )
      if (!res.ok) throw new Error(`Delegation status failed: ${res.status}`)
      const data = await res.json()
      if (data.status === 'completed' || data.status === 'failed') {
        return {
          status: data.status,
          final_state: data.final_state,
          completed_at: data.completed_at,
        }
      }
      await new Promise((r) => setTimeout(r, pollIntervalMs))
    }
    throw new Error('Delegation completion timeout')
  }
}
