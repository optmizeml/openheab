/**
 * ExecutionOS Sidecar — Panel: Pair screen + Autopilot console
 * No credentials in DOM. Device token in chrome.storage.local only. Respect protocol safety.
 */

const MAX_CHAINED = 3
const DEFAULT_DEVICE_LABEL = 'Chrome Sidecar'
const FEED_POLL_MS = 5000

let stopRequested = false
let feedPollTimer = null
let undoCountdownTimer = null
let executeInFlight = false
let lastExecuteTime = 0
const EXECUTE_COOLDOWN_MS = 1000 // 1s cooldown between execute calls
let executeInFlight = false
let lastExecuteTime = 0
const EXECUTE_COOLDOWN_MS = 1000 // 1s cooldown between execute calls

function showView(viewId) {
  document.getElementById('view-pair').classList.remove('show')
  document.getElementById('view-console').classList.remove('show')
  const el = document.getElementById(viewId)
  if (el) el.classList.add('show')
}

function getStoredState() {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      [
        'deviceToken',
        'baseUrl',
        'orgId',
        'deviceId',
        'sidecar_device_id',
        'sidecarLastState',
        'sseConnectedAt',
        'sseUnauthorized',
        'sidecarActiveTabId',
        'pairingState',
      ],
      (r) => {
        const tabId = r.sidecarActiveTabId
        if (tabId) {
          chrome.storage.local.get(['sidecar_tab_' + tabId], (r2) => {
            resolve({ ...r, activeBinding: r2['sidecar_tab_' + tabId] || null })
          })
        } else {
          resolve({ ...r, activeBinding: null })
        }
      }
    )
  })
}

function requestTabContext() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'REQUEST_TAB_CONTEXT' }, (r) => {
      resolve(r || { tab_context_hash: null, landmark_count: 0 })
    })
  })
}

async function requestSubjectCandidates() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'REQUEST_SUBJECT_CANDIDATES' }, (r) => {
      resolve(r?.candidates || [])
    })
  })
}

function renderConnectionStatus(stored) {
  const el = document.getElementById('connection-status')
  const detail = document.getElementById('connection-detail')
  const repairLink = document.getElementById('link-repair')
  el.className = 'status'
  if (stored.sseUnauthorized) {
    el.textContent = 'Reconnect required'
    el.classList.add('expired')
    detail.style.display = 'none'
    showReconnectButton()
    if (repairLink) {
      repairLink.style.display = 'none'
    }
    return
  }
  if (repairLink) repairLink.style.display = 'none'
  if (!stored.deviceToken) {
    el.textContent = 'Disconnected'
    el.classList.add('none')
    detail.style.display = 'none'
    return
  }
  el.textContent = 'Connected'
  el.classList.add('connected')
  // Never show token/organization/workspace details
  detail.style.display = 'none'
  // Hide reconnect button when connected
  const reconnectBtn = document.getElementById('btn-reconnect')
  if (reconnectBtn) reconnectBtn.style.display = 'none'
}

function showReconnectButton() {
  let reconnectBtn = document.getElementById('btn-reconnect')
  if (!reconnectBtn) {
    reconnectBtn = document.createElement('button')
    reconnectBtn.id = 'btn-reconnect'
    reconnectBtn.className = 'btn-primary'
    reconnectBtn.textContent = 'Reconnect'
    reconnectBtn.style.cssText = 'margin-top: 8px; width: 100%;'
    reconnectBtn.addEventListener('click', onReconnect)
    
    const connectionSection = document.querySelector('.section')
    if (connectionSection) {
      connectionSection.appendChild(reconnectBtn)
    }
  }
  reconnectBtn.style.display = 'block'
}

function renderStateSummary(data) {
  const el = document.getElementById('state-summary')
  if (!data || !data.states || data.states.length === 0) {
    el.textContent = '—'
    return
  }
  const s = data.states[0]
  const parts = [
    s.state,
    'finality: ' + (s.finality || 'soft'),
    'canonical: ' + !!s.canonical,
    'assumed: ' + !!s.assumed,
    'reliance: ' + (s.reliance || 'advisory'),
    'authority_stage: ' + (s.authority_stage || 'advisory'),
  ]
  if (s.subject) parts.push('subject: ' + (s.subject.type || '') + ' / ' + (s.subject.fingerprint || '').slice(0, 8))
  el.textContent = parts.join(' · ')
}

function renderCounts(data) {
  document.getElementById('pending-count').textContent = data?.pendingPlanCount ?? 0
  document.getElementById('manual-count').textContent = data?.manualLoginRequiredCount ?? 0
}

function setCurrentTask(label) {
  const wrap = document.getElementById('current-task')
  const lab = document.getElementById('current-task-label')
  if (label) {
    wrap.style.display = 'block'
    lab.textContent = label
  } else {
    wrap.style.display = 'none'
  }
}

function setLastError(text) {
  const el = document.getElementById('last-error-box')
  el.style.display = text ? 'block' : 'none'
  el.textContent = text || ''
}

function showManualLoginMsg(show) {
  const el = document.getElementById('manual-login-msg')
  el.style.display = show ? 'block' : 'none'
  document.getElementById('btn-continue').style.display = show ? 'block' : 'none'
}

function showSkippedMsg(show) {
  document.getElementById('skipped-msg').style.display = show ? 'block' : 'none'
}

function showWrongPageMsg(show) {
  document.getElementById('wrong-page-msg').style.display = show ? 'block' : 'none'
}

function getBaseUrl(stored) {
  return (stored.baseUrl || 'http://localhost:3000').replace(/\/$/, '')
}

async function callPlan(baseUrl, token, subjectType, fingerprint, tabContext) {
  const body = { subjectType, fingerprint }
  if (tabContext) body.tab_context = tabContext
  const res = await fetch(baseUrl + '/api/sidecar/plan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    credentials: 'omit',
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    if (res.status === 401) throw new Error('Device token invalid or rotated. Re-pair or refresh.')
    throw new Error(text || res.statusText)
  }
  return res.json()
}

async function callExecute(baseUrl, token, payload) {
  // Rate limiting: prevent concurrent requests and enforce cooldown
  if (executeInFlight) {
    throw new Error('Execution already in progress. Please wait.')
  }
  const now = Date.now()
  if (lastExecuteTime > 0 && now - lastExecuteTime < EXECUTE_COOLDOWN_MS) {
    throw new Error('Please wait before executing again.')
  }
  
  executeInFlight = true
  lastExecuteTime = now
  
  try {
    // Protocol version handshake (load from version.js)
    let extVersion = '1.0.0'
    try {
      // Try to load from version module (if available)
      const versionModule = await import(chrome.runtime.getURL('src/version.js'))
      extVersion = versionModule.EXT_VERSION || extVersion
    } catch {
      // Fallback to default
    }
    
    const headers = {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token,
      'X-ExecutionOS-Ext-Version': extVersion,
      'X-ExecutionOS-Ext-Proto': '1',
    }
    
    const res = await fetch(baseUrl + '/api/sidecar/execute', {
      method: 'POST',
      headers,
      credentials: 'omit', // Never send cookies
      body: JSON.stringify(payload),
    })
    
    // Check for min version requirement
    const minVersion = res.headers.get('X-ExecutionOS-Min-Ext-Version')
    if (minVersion) {
      // Extension outdated - show update prompt
      showUpdateRequired(minVersion)
      throw new Error('Extension update required')
    }
    if (!res.ok) {
      const text = await res.text()
      if (res.status === 401) {
        chrome.storage.local.set({ sseUnauthorized: true })
        renderConnectionStatus({ sseUnauthorized: true })
        // Show reconnect button for self-healing
        showReconnectButton()
        throw new Error('Authentication required. Click Reconnect to re-pair.')
      }
      
      // Check for kill switch response
      try {
        const errorData = JSON.parse(text)
        if (errorData.reasonCode === 'GLOBAL_DISABLED' || errorData.reasonCode === 'ORG_DISABLED' || errorData.reasonCode === 'EXECUTION_DISABLED') {
          showKillSwitchBanner(errorData.reasonCode)
          throw new Error('Execution paused by system safety.')
        }
      } catch {
        // Not JSON, continue with text redaction
      }
      
      // Redact error messages (no tokens, org IDs, device IDs)
      const redacted = redactError(text || res.statusText)
      throw new Error(redacted)
    }
    
    const data = await res.json()
    
    // Check for kill switch in response
    if (data.decision === 'blocked_guardian' && (data.reasonCode === 'GLOBAL_DISABLED' || data.reasonCode === 'ORG_DISABLED' || data.reasonCode === 'EXECUTION_DISABLED')) {
      showKillSwitchBanner(data.reasonCode)
    }
    
    return data
  } finally {
    executeInFlight = false
  }
}

function redactError(errorText) {
  if (!errorText) return 'Execution failed'
  
  // Try to parse structured error response
  try {
    const errorData = JSON.parse(errorText)
    if (errorData.error_code) {
      return getRedactedErrorMessage(errorData.error_code)
    }
  } catch {
    // Not JSON, continue with text redaction
  }
  
  // Redact tokens, org IDs, device IDs from raw text
  let redacted = errorText
    .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '[ID]')
    .replace(/[A-Za-z0-9_-]{32,}/g, (match) => {
      // Likely token or long ID
      if (match.length > 40) return '[TOKEN]'
      return match
    })
  return redacted || 'Execution failed'
}

function getRedactedErrorMessage(errorCode) {
  // Map error codes to user-friendly messages (no secrets/tokens/org IDs)
  const errorMap = {
    'RATE_LIMITED': 'Too many requests. Please wait before trying again.',
    'BLOCKED_GUARDIAN': 'Execution paused by protocol safety.',
    'BLOCKED_BY_SCOPE': 'Execution blocked: missing scope binding.',
    'MANUAL_LOGIN_REQUIRED': 'Manual login required.',
    'TAB_CONTEXT_MISMATCH': 'Page context changed. Return to the original tab.',
    'SESSION_EXPIRED': 'Session expired. Please try again.',
    'DEVICE_REVOKED': 'Device access revoked. Re-pair required.',
    'EXECUTION_FAILED': 'Execution failed. Check connection and try again.',
    'VALIDATION_ERROR': 'Invalid request. Please check your input.',
    'INTERNAL_ERROR': 'Execution failed. Please try again.',
  }
  return errorMap[errorCode] || 'Execution failed. Please try again.'
}

function showUpdateRequired(minVersion) {
  const updateEl = document.getElementById('update-required') || document.createElement('div')
  updateEl.id = 'update-required'
  updateEl.style.cssText = 'margin-top: 8px; padding: 8px; background: #fa0; border: 1px solid #f80; border-radius: 4px; font-size: 11px; color: #000;'
  updateEl.innerHTML = `
    <div style="margin-bottom: 6px;">Update required (min: ${minVersion})</div>
    <button id="btn-open-store" class="btn-primary btn-small">Open store listing</button>
  `
  
  const subjectSection = document.querySelector('.section')
  if (subjectSection && !document.getElementById('update-required')) {
    subjectSection.appendChild(updateEl)
    
    document.getElementById('btn-open-store').addEventListener('click', async () => {
      // Detect browser and open appropriate store
      const userAgent = navigator.userAgent.toLowerCase()
      const stored = await getStoredState()
      const baseUrl = getBaseUrl(stored)
      let storeUrl = '/public/install/chrome'
      if (userAgent.includes('edg')) {
        storeUrl = '/public/install/edge'
      } else if (userAgent.includes('firefox')) {
        storeUrl = '/public/install/firefox'
      }
      chrome.tabs.create({ url: baseUrl + storeUrl })
    })
  }
}

async function onReconnect() {
  // Self-healing: re-run pairing flow
  const stored = await getStoredState()
  const baseUrl = getBaseUrl(stored)
  
  // Clear old token and unauthorized flag
  chrome.storage.local.remove(['deviceToken', 'orgId', 'sseUnauthorized'])
  
  // Show pairing view
  showView('view-pair')
  
  // Hide reconnect button
  const reconnectBtn = document.getElementById('btn-reconnect')
  if (reconnectBtn) reconnectBtn.style.display = 'none'
  
  // Re-run pairing
  await onPair()
}

function showExecuteResult(data) {
  const el = document.getElementById('execute-result')
  if (!el) return
  el.style.display = 'block'
  const decision = data.decision || ''
  
  // Use why-blocked.ts explanations for consistency
  let msg = ''
  let whyExplanation = ''
  
  if (decision === 'skipped_by_contract') {
    msg = 'Skipped by protocol contract.'
    whyExplanation = 'Execution not allowed under protocol safety.'
  } else if (decision === 'blocked_guardian') {
    msg = 'Execution paused by protocol safety.'
    if (data.reasonCode === 'GLOBAL_DISABLED' || data.reasonCode === 'ORG_DISABLED' || data.reasonCode === 'EXECUTION_DISABLED') {
      whyExplanation = 'Execution paused by system safety.'
      showKillSwitchBanner(data.reasonCode)
    } else {
      whyExplanation = data.guardianMode === 'halted' 
        ? 'Execution paused: protocol guardian is halted.'
        : data.guardianMode === 'unsafe'
        ? 'Execution paused: protocol guardian is unsafe.'
        : 'Execution paused by protocol safety.'
      updateGuardianBanner(data.guardianMode || 'unsafe')
    }
  } else if (decision === 'blocked_by_scope') {
    msg = 'Blocked: missing scope binding.'
    whyExplanation = 'Blocked: no execution scopes enabled. Enable scopes in execution settings.'
    showGuidedRecovery('missing_scopes')
  } else if (decision === 'manual_login_required') {
    msg = 'Manual login required.'
    whyExplanation = data.reasonCode === 'tab_context_mismatch'
      ? 'Manual login required: page context changed. Complete login in the tab, then continue.'
      : 'Manual login required. Complete login in the tab, then continue.'
    showManualLoginMsg(true)
    document.getElementById('btn-continue').style.display = 'block'
    document.getElementById('btn-open-login').style.display = 'inline-block'
    if (data.reasonCode === 'tab_context_mismatch') {
      document.getElementById('wrong-page-msg').style.display = 'block'
    }
  } else if (decision === 'enqueued') {
    const plane = data.plane || ''
    msg = 'Enqueued (' + (plane !== 'none' ? plane : '') + ').'
    if (data.usedSkill && data.usedSkill.name) {
      msg += ' Skill: ' + data.usedSkill.name + (data.usedSkill.version ? ' v' + data.usedSkill.version : '') + '.'
    }
    // TAPL: Show proposal status
    if (data.plannerMetadata) {
      if (data.plannerMetadata.proposed && data.plannerMetadata.accepted) {
        msg = 'Plan selected.'
      } else if (data.plannerMetadata.proposed && !data.plannerMetadata.accepted) {
        msg = 'Using safe plan.'
        if (data.plannerMetadata.rejectionReasonCode) {
          whyExplanation = data.explanation?.why || whyExplanation || 'Proposed plan rejected — using safe plan.'
        }
      }
    }
    whyExplanation = whyExplanation || 'Execution enqueued. Check Activity feed for status.'
    fetchFeed()
    updateLastExecutionDecision(decision, data.plane || 'none')
  } else if (decision === 'no_plan') {
    msg = 'No plan.'
    whyExplanation = 'No execution plan available for this subject.'
  } else {
    msg = decision || 'Done.'
    whyExplanation = data.reasonCode || ''
  }
  
  // Show calm, single-line outcome with "Why" explanation
  el.innerHTML = `<div style="color: #eee;">${escapeHtml(msg)}</div>${whyExplanation ? `<div style="color: #aaa; font-size: 10px; margin-top: 4px;">${escapeHtml(whyExplanation)}</div>` : ''}`
  
  // ACL: Show coordination warning if present
  if (data.coordinationWarning) {
    const warningEl = document.getElementById('coordination-warning') || document.createElement('div')
    warningEl.id = 'coordination-warning'
    warningEl.style.cssText = 'margin-top: 8px; padding: 8px; background: #fef3c7; border: 1px solid #fbbf24; border-radius: 4px; font-size: 12px; color: #92400e;'
    warningEl.textContent = data.coordinationWarning
    if (!document.getElementById('coordination-warning')) {
      el.appendChild(warningEl)
    }
  } else {
    const existingWarning = document.getElementById('coordination-warning')
    if (existingWarning) existingWarning.remove()
  }
  
  if (data.guardianMode) {
    updateGuardianBanner(data.guardianMode)
  }
}

async function sendReport(baseUrl, token, payload) {
  const res = await fetch(baseUrl + '/api/sidecar/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    credentials: 'omit',
    body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(await res.text().catch(() => res.statusText))
  return res.json()
}

function shouldSkipExecution(state) {
  if (!state) return true
  if (state.assumed === true) return true
  if (state.reliance === 'must_rely') return true
  if (state.finality === 'irreversible') return true
  return false
}

function getSubjectFromStored(stored) {
  const binding = stored.activeBinding
  if (binding?.subjectType && binding?.subjectFingerprint) {
    return { subjectType: binding.subjectType, fingerprint: binding.subjectFingerprint, tab_context: binding.tab_context_hash }
  }
  const data = stored.sidecarLastState
  const states = data?.states || []
  const s = states[0]?.subject
  if (s) return { subjectType: s.type, fingerprint: s.fingerprint, tab_context: binding?.tab_context_hash }
  return {
    subjectType: (document.getElementById('subject-type') && document.getElementById('subject-type').value.trim()) || 'task',
    fingerprint: (document.getElementById('subject-fingerprint') && document.getElementById('subject-fingerprint').value.trim()) || 'unknown',
    tab_context: binding ? binding.tab_context_hash : undefined,
  }
}

async function runOnePlan(stored, tabContextOverride) {
  const baseUrl = getBaseUrl(stored)
  const token = stored.deviceToken
  const subj = getSubjectFromStored(stored)
  const tab_context = tabContextOverride !== undefined ? tabContextOverride : subj.tab_context

  const planRes = await callPlan(baseUrl, token, subj.subjectType, subj.fingerprint, tab_context).catch((e) => {
    setLastError((e && e.message) || 'Plan failed')
    return null
  })
  if (!planRes) return { done: true, manualLoginRequired: false }

  if (planRes.manualLoginRequired && planRes.reason === 'wrong_page') {
    showWrongPageMsg(true)
    return { done: true, manualLoginRequired: true }
  }
  if (planRes.manualLoginRequired) {
    showManualLoginMsg(true)
    return { done: true, manualLoginRequired: true }
  }
  if (planRes.reason === 'missing_scope_binding' || planRes.reason === 'wrong_page') {
    showSkippedMsg(true)
    return { done: true, manualLoginRequired: false }
  }

  const state = planRes.state
  if (shouldSkipExecution(state)) {
    await sendReport(baseUrl, token, {
      subjectType: subj.subjectType,
      fingerprint: subj.fingerprint,
      state: state?.state || 'unknown',
      skippedByContract: true,
      tab_context: tab_context || undefined,
      source: 'sidecar',
    }).catch(() => {})
    showSkippedMsg(true)
    return { done: true, manualLoginRequired: false }
  }

  if (!planRes.plan || !planRes.plan.steps || planRes.plan.steps.length === 0) {
    return { done: true, manualLoginRequired: false }
  }

  setCurrentTask(planRes.plan.steps[0].type || 'run')
  const result = await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: 'RUN_PLAN', plan: planRes.plan, nonDestructiveOnly: state?.guardianDegraded === true },
      resolve
    )
  })

  const reportPayload = {
    subjectType: subj.subjectType,
    fingerprint: subj.fingerprint,
    state: result?.observedState ?? state?.state ?? 'unknown',
    executionEventId: planRes.plan.executionEventId,
    tab_context: tab_context || undefined,
    observationAllowlistOnly: true,
    source: 'sidecar',
  }
  if (result?.manualLoginRequired) {
    reportPayload.manualLoginRequired = true
    await sendReport(baseUrl, token, reportPayload).catch(() => {})
    showManualLoginMsg(true)
    setCurrentTask(null)
    document.getElementById('btn-stop').style.display = 'none'
    return { done: true, manualLoginRequired: true }
  }
  if (result?.skippedByContract) reportPayload.skippedByContract = true
  await sendReport(baseUrl, token, reportPayload).catch((e) => setLastError((e && e.message) || 'Report failed'))
  setCurrentTask(null)
  document.getElementById('btn-stop').style.display = 'none'
  return { done: true, manualLoginRequired: false, chained: true }
}

async function onRunSkill() {
  const stored = await getStoredState()
  if (!stored.deviceToken || !stored.baseUrl) {
    renderConnectionStatus(stored)
    return
  }
  if (executeInFlight) {
    setLastError('Execution already in progress. Please wait.')
    return
  }
  showSkippedMsg(false)
  showWrongPageMsg(false)
  showManualLoginMsg(false)
  setLastError(null)
  document.getElementById('execute-result').style.display = 'none'
  
  // Disable execute buttons while in flight
  const runSkillBtn = document.getElementById('btn-run-skill')
  const runNextBtn = document.getElementById('btn-run-next')
  const runAllBtn = document.getElementById('btn-run-all')
  if (runSkillBtn) runSkillBtn.disabled = true
  if (runNextBtn) runNextBtn.disabled = true
  if (runAllBtn) runAllBtn.disabled = true
  
  const subj = getSubjectFromStored(stored)
  const tabCtx = await requestTabContext()
  const baseUrl = getBaseUrl(stored)
  try {
    const data = await callExecute(baseUrl, stored.deviceToken, {
      orgId: stored.orgId,
      subject_type: subj.subjectType,
      subject_fingerprint: subj.fingerprint,
      tab_context: tabCtx && tabCtx.tab_context_hash ? { tab_context_hash: tabCtx.tab_context_hash } : undefined,
      expected_tab_context_hash: stored.activeBinding && stored.activeBinding.tab_context_hash ? stored.activeBinding.tab_context_hash : undefined,
      mode: 'skill',
    })
    showExecuteResult(data)
  } catch (e) {
    setLastError(redactError((e && e.message) || 'Execute failed'))
  } finally {
    // Re-enable buttons
    if (runSkillBtn) runSkillBtn.disabled = false
    if (runNextBtn) runNextBtn.disabled = false
    if (runAllBtn) runAllBtn.disabled = false
  }
}

async function onRunNext() {
  const stored = await getStoredState()
  if (!stored.deviceToken || !stored.baseUrl) {
    renderConnectionStatus(stored)
    return
  }
  if (executeInFlight) {
    setLastError('Execution already in progress. Please wait.')
    return
  }
  showSkippedMsg(false)
  showWrongPageMsg(false)
  setLastError(null)
  document.getElementById('execute-result').style.display = 'none'
  
  // Disable execute buttons while in flight
  const runSkillBtn = document.getElementById('btn-run-skill')
  const runNextBtn = document.getElementById('btn-run-next')
  const runAllBtn = document.getElementById('btn-run-all')
  if (runSkillBtn) runSkillBtn.disabled = true
  if (runNextBtn) runNextBtn.disabled = true
  if (runAllBtn) runAllBtn.disabled = true
  
  const subj = getSubjectFromStored(stored)
  const tabCtx = await requestTabContext()
  const baseUrl = getBaseUrl(stored)
  try {
    const data = await callExecute(baseUrl, stored.deviceToken, {
      orgId: stored.orgId,
      subject_type: subj.subjectType,
      subject_fingerprint: subj.fingerprint,
      tab_context: tabCtx && tabCtx.tab_context_hash ? { tab_context_hash: tabCtx.tab_context_hash } : undefined,
      expected_tab_context_hash: stored.activeBinding && stored.activeBinding.tab_context_hash ? stored.activeBinding.tab_context_hash : undefined,
      mode: 'next',
    })
    showExecuteResult(data)
  } catch (e) {
    setLastError(redactError((e && e.message) || 'Execute failed'))
  } finally {
    // Re-enable buttons
    if (runSkillBtn) runSkillBtn.disabled = false
    if (runNextBtn) runNextBtn.disabled = false
    if (runAllBtn) runAllBtn.disabled = false
  }
}

async function onRunAll() {
  const stored = await getStoredState()
  if (!stored.deviceToken || !stored.baseUrl) {
    renderConnectionStatus(stored)
    return
  }
  if (executeInFlight) {
    setLastError('Execution already in progress. Please wait.')
    return
  }
  showSkippedMsg(false)
  showWrongPageMsg(false)
  setLastError(null)
  document.getElementById('execute-result').style.display = 'none'
  
  // Disable execute buttons while in flight
  const runSkillBtn = document.getElementById('btn-run-skill')
  const runNextBtn = document.getElementById('btn-run-next')
  const runAllBtn = document.getElementById('btn-run-all')
  if (runSkillBtn) runSkillBtn.disabled = true
  if (runNextBtn) runNextBtn.disabled = true
  if (runAllBtn) runAllBtn.disabled = true
  
  const subj = getSubjectFromStored(stored)
  const tabCtx = await requestTabContext()
  const baseUrl = getBaseUrl(stored)
  const maxSteps = parseInt(document.getElementById('max-steps') && document.getElementById('max-steps').value, 10) || 3
  try {
    const data = await callExecute(baseUrl, stored.deviceToken, {
      orgId: stored.orgId,
      subject_type: subj.subjectType,
      subject_fingerprint: subj.fingerprint,
      tab_context: tabCtx && tabCtx.tab_context_hash ? { tab_context_hash: tabCtx.tab_context_hash } : undefined,
      expected_tab_context_hash: stored.activeBinding && stored.activeBinding.tab_context_hash ? stored.activeBinding.tab_context_hash : undefined,
      mode: 'all_safe',
      maxSteps,
    })
    showExecuteResult(data)
  } catch (e) {
    setLastError(redactError((e && e.message) || 'Execute failed'))
  } finally {
    // Re-enable buttons
    if (runSkillBtn) runSkillBtn.disabled = false
    if (runNextBtn) runNextBtn.disabled = false
    if (runAllBtn) runAllBtn.disabled = false
  }
}

async function onContinue() {
  if (executeInFlight) {
    setLastError('Execution already in progress. Please wait.')
    return
  }
  showManualLoginMsg(false)
  showWrongPageMsg(false)
  document.getElementById('btn-open-login').style.display = 'none'
  const stored = await getStoredState()
  const subj = getSubjectFromStored(stored)
  
  // Re-request tab context to get fresh hash after manual login
  const tabCtx = await requestTabContext()
  
  const baseUrl = getBaseUrl(stored)
  try {
    const data = await callExecute(baseUrl, stored.deviceToken, {
      orgId: stored.orgId,
      subject_type: subj.subjectType,
      subject_fingerprint: subj.fingerprint,
      tab_context: tabCtx && tabCtx.tab_context_hash ? { tab_context_hash: tabCtx.tab_context_hash } : undefined,
      expected_tab_context_hash: stored.activeBinding && stored.activeBinding.tab_context_hash ? stored.activeBinding.tab_context_hash : undefined,
      mode: 'all_safe', // Use all_safe mode for Continue after manual login
    })
    
    // If still tab context mismatch, show guidance
    if (data.decision === 'manual_login_required' && data.reasonCode === 'tab_context_mismatch') {
      document.getElementById('wrong-page-msg').style.display = 'block'
      document.getElementById('wrong-page-msg').textContent = 'You are on a different page. Return to the original tab.'
    }
    
    showExecuteResult(data)
  } catch (e) {
    setLastError(redactError((e && e.message) || 'Execute failed'))
  }
}

async function onOpenLogin() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url) {
      try {
        const url = new URL(tabs[0].url)
        // Try common login paths
        const loginPaths = ['/login', '/signin', '/sign-in', '/auth', '/account/login']
        const loginUrl = url.origin + loginPaths[0] // Default to /login
        chrome.tabs.create({ url: loginUrl })
      } catch (_) {
        // Fallback: open same domain root
        try {
          const url = new URL(tabs[0].url)
          chrome.tabs.create({ url: url.origin })
        } catch {
          alert('Open the login page manually: ' + (tabs[0].url.match(/^https?:\/\/([^\/]+)/)?.[1] || 'this site') + '/login')
        }
      }
    }
  })
}

async function onPair() {
  const errEl = document.getElementById('pair-error')
  errEl.style.display = 'none'
  errEl.textContent = ''

  // Store pairing state for resilience
  const pairingState = {
    pairing: true,
    startedAt: Date.now(),
    lastErrorCode: null,
  }
  chrome.storage.local.set({ pairingState })

  const stored = await getStoredState()
  let deviceId = stored.sidecar_device_id
  if (!deviceId) {
    deviceId = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'sid-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10)
    chrome.storage.local.set({ sidecar_device_id: deviceId })
  }
  const baseUrl = getBaseUrl(stored)

  // Step 1: Request pairing session
  let sessionId = null
  try {
    const sessionRes = await fetch(baseUrl + '/api/public/pair/session', {
      method: 'POST',
      credentials: 'include', // Include cookies for session
    }).catch((e) => ({ ok: false, status: 0, text: () => Promise.resolve(e.message) }))

    if (!sessionRes.ok) {
      if (sessionRes.status === 401) {
        // Not logged in - open install page
        chrome.tabs.create({ url: baseUrl + '/public/install?pair=1' })
        errEl.textContent = 'Open install page'
        errEl.style.display = 'block'
        chrome.storage.local.set({ pairingState: null })
        return
      }
      if (sessionRes.status === 429) {
        const data = await sessionRes.json().catch(() => ({}))
        errEl.textContent = 'Try again later'
        errEl.style.display = 'block'
        chrome.storage.local.set({ pairingState: null })
        return
      }
      const text = await (sessionRes.text && sessionRes.text()).catch(() => String(sessionRes.status))
      errEl.textContent = text || 'Failed to create pairing session'
      errEl.style.display = 'block'
      chrome.storage.local.set({ pairingState: null })
      return
    }

    const sessionData = await sessionRes.json()
    sessionId = sessionData.session_id
  } catch (e) {
    errEl.textContent = 'Failed to create pairing session'
    errEl.style.display = 'block'
    chrome.storage.local.set({ pairingState: null })
    return
  }

  if (!sessionId) {
    errEl.textContent = 'No session ID received'
    errEl.style.display = 'block'
    chrome.storage.local.set({ pairingState: null })
    return
  }

  // Step 2: Claim session and register device
  const labelInput = (document.getElementById('pair-label')?.value.trim() || DEFAULT_DEVICE_LABEL).slice(0, 32)
  
  try {
    const claimRes = await fetch(baseUrl + '/api/public/pair/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include', // Include cookies for session validation
      body: JSON.stringify({
        session_id: sessionId,
        device_id: deviceId,
        device_label: labelInput,
      }),
    }).catch((e) => ({ ok: false, status: 0, text: () => Promise.resolve(e.message) }))

    if (!claimRes.ok) {
      const text = await (claimRes.text && claimRes.text()).catch(() => String(claimRes.status))
      const errorData = await claimRes.json().catch(() => ({}))
      const errorCode = errorData.error_code || 'UNKNOWN'

      if (claimRes.status === 410 || (claimRes.status === 404 && errorCode === 'SESSION_EXPIRED')) {
        // Session expired - retry once with new session
        errEl.textContent = 'Session expired. Retrying...'
        errEl.style.display = 'block'
        setTimeout(() => onPair(), 1000)
        return
      }
      if (claimRes.status === 409) {
        // Already claimed by another device
        chrome.tabs.create({ url: baseUrl + '/public/install?pair=1' })
        errEl.textContent = 'This session is already paired'
        errEl.style.display = 'block'
        chrome.storage.local.set({ pairingState: null })
        return
      }
      if (claimRes.status === 429) {
        errEl.textContent = 'Try again later'
        errEl.style.display = 'block'
        chrome.storage.local.set({ pairingState: null })
        return
      }
      errEl.textContent = text || 'Pairing failed'
      errEl.style.display = 'block'
      chrome.storage.local.set({ pairingState: { ...pairingState, lastErrorCode: errorCode } })
      return
    }

    const data = await claimRes.json()
    if (!data.device_token) {
      errEl.textContent = 'No device token in response'
      errEl.style.display = 'block'
      chrome.storage.local.set({ pairingState: null })
      return
    }

    // Step 3: Store device token
    chrome.storage.local.set({
      deviceToken: data.device_token,
      baseUrl,
      orgId: data.organization_id || null,
      deviceId: deviceId,
      sseUnauthorized: false,
      justPaired: true, // Mark as first-run
      pairingState: null, // Clear pairing state
    })

    // Step 4: Verify connection (connected proof)
    try {
      // Never expose org ID in URL; use Authorization header only
      const statusRes = await fetch(baseUrl + '/api/sidecar/status', {
        headers: { Authorization: 'Bearer ' + data.device_token },
        credentials: 'omit', // Never send cookies
      })

      if (!statusRes.ok && statusRes.status === 401) {
        // Token invalid - clear and show error
        chrome.storage.local.remove(['deviceToken', 'orgId'])
        errEl.textContent = 'Re-pair required'
        errEl.style.display = 'block'
        return
      }
    } catch (e) {
      // Best-effort; continue even if status check fails
    }

    showView('view-console')
    const st = await getStoredState()
    renderConnectionStatus(st)
    
    // PHASE 1: Auto-detect current site and suggest binding
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
        if (tabs[0] && tabs[0].url) {
          try {
            const url = new URL(tabs[0].url)
            const hostname = url.hostname.toLowerCase()
            
            // Auto-suggest subject based on site
            let suggestedType = 'task'
            let suggestedFingerprint = hostname.replace(/\./g, '-')
            
            // Try to extract meaningful subject from URL
            const pathParts = url.pathname.split('/').filter(p => p)
            if (pathParts.length > 0) {
              const lastPart = pathParts[pathParts.length - 1]
              if (lastPart && lastPart.length < 50) {
                suggestedFingerprint = lastPart
              }
            }
            
            // Set suggested values
            document.getElementById('subject-type').value = suggestedType
            document.getElementById('subject-fingerprint').value = suggestedFingerprint
            
            // Show first-run message
            const firstRunMsg = document.createElement('div')
            firstRunMsg.id = 'first-run-msg'
            firstRunMsg.style.cssText = 'margin-top: 8px; padding: 8px; background: #2a4e2a; border: 1px solid #4a8; border-radius: 4px; font-size: 11px; color: #8f8;'
            firstRunMsg.textContent = 'Safe execution available.'
            const subjectSection = document.querySelector('.section')
            if (subjectSection && !document.getElementById('first-run-msg')) {
              subjectSection.appendChild(firstRunMsg)
            }
            
            // Make "Run all safe steps" more prominent
            const runAllBtn = document.getElementById('btn-run-all')
            if (runAllBtn) {
              runAllBtn.className = 'btn-primary'
              runAllBtn.style.width = '100%'
              runAllBtn.style.marginTop = '8px'
            }
          } catch {
            // Best-effort
          }
        }
      })
    } catch {
      // Best-effort
    }
    
    initConsole(st)
  } catch (e) {
    errEl.textContent = 'Pairing failed'
    errEl.style.display = 'block'
    chrome.storage.local.set({ pairingState: null })
  }
}

async function onSaveSubject() {
  const subjectType = document.getElementById('subject-type').value.trim()
  const fingerprint = document.getElementById('subject-fingerprint').value.trim()
  if (subjectType && fingerprint) {
    chrome.storage.local.set({ sidecarCurrentSubject: { subjectType, fingerprint } })
  }
}

async function onBindToTab() {
  const subjectType = document.getElementById('subject-type').value.trim() || 'task'
  const fingerprint = document.getElementById('subject-fingerprint').value.trim() || 'unknown'
  chrome.runtime.sendMessage(
    { type: 'BIND_TO_TAB', subjectType, subjectFingerprint: fingerprint },
    async (r) => {
      if (r && r.ok) {
        const el = document.getElementById('bound-info')
        el.style.display = 'block'
        const stored = await getStoredState()
        const lastDecision = stored.lastExecutionDecision || null
        const lastDecisionTime = stored.lastExecutionDecisionTime || null
        let info =
          'Bound: ' +
          subjectType +
          ' / ' +
          fingerprint.slice(0, 8) +
          '… · tab_context: ' +
          (r.binding && r.binding.tab_context_hash ? r.binding.tab_context_hash.slice(0, 12) + '…' : '—')
        if (lastDecision && lastDecisionTime) {
          info += ' · Last: ' + lastDecision + ' (' + formatTime(lastDecisionTime) + ')'
        }
        el.textContent = info

        // DNEL: Create subject binding via API
        if (stored.deviceToken && stored.orgId && r.binding) {
          try {
            const tabCtx = await requestTabContext()
            const providerHint = await getProviderHintFromUrl()
            await fetch(getBaseUrl(stored) + '/api/sidecar/binding', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + stored.deviceToken,
              },
              credentials: 'omit',
              body: JSON.stringify({
                subject_type: subjectType,
                subject_fingerprint: fingerprint,
                tab_context_hash: tabCtx?.tab_context_hash || r.binding.tab_context_hash,
                provider_hint: providerHint,
              }),
            }).catch(() => {})
          } catch {
            // best-effort
          }
        }
      }
    }
  )
}

async function getProviderHintFromUrl() {
  return new Promise((resolve) => {
    try {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0] && tabs[0].url) {
          try {
            const url = new URL(tabs[0].url)
            const hostname = url.hostname.toLowerCase()
            if (hostname.includes('slack.com')) return resolve('slack')
            if (hostname.includes('atlassian.net') || hostname.includes('jira')) return resolve('jira')
            if (hostname.includes('zendesk.com')) return resolve('zendesk')
            if (hostname.includes('salesforce.com') || hostname.includes('force.com')) return resolve('salesforce')
            if (hostname.includes('okta.com')) return resolve('okta')
            if (hostname.includes('google.com') || hostname.includes('gmail.com')) return resolve('google')
            if (hostname.includes('stripe.com')) return resolve('stripe')
            if (hostname.includes('microsoft.com') || hostname.includes('office.com') || hostname.includes('teams')) return resolve('microsoft')
          } catch {
            return resolve('web')
          }
        }
        return resolve('web')
      })
    } catch {
      return resolve('web')
    }
  })
}

async function onSaveDefaultForTab() {
  const subjectType = document.getElementById('subject-type').value.trim() || 'task'
  const fingerprint = document.getElementById('subject-fingerprint').value.trim() || 'unknown'
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].id) {
      chrome.storage.local.set({
        ['sidecar_tab_default_' + tabs[0].id]: { subjectType, fingerprint },
      })
      alert('Default subject saved for this tab')
    }
  })
}

function updateLastExecutionDecision(decision, plane) {
  chrome.storage.local.set({
    lastExecutionDecision: decision + (plane !== 'none' ? ' (' + plane + ')' : ''),
    lastExecutionDecisionTime: new Date().toISOString(),
  })
}

function updateGuardianBanner(mode) {
  const banner = document.getElementById('guardian-banner')
  if (!banner) return
  const blocked = mode === 'halted' || mode === 'unsafe'
  const degraded = mode === 'degraded'
  if (blocked || degraded) {
    banner.style.display = 'block'
    banner.style.background = blocked ? '#822' : '#442'
    banner.style.color = '#fff'
    banner.textContent =
      'Guardian: ' +
      mode +
      (blocked ? '. Execution paused by protocol safety.' : '. Only non-destructive actions allowed.')
    const runSkillBtn = document.getElementById('btn-run-skill')
    const runNextBtn = document.getElementById('btn-run-next')
    const runAllBtn = document.getElementById('btn-run-all')
    const hiddenMsg = document.getElementById('destructive-buttons-hidden')
    if (blocked) {
      if (runSkillBtn) runSkillBtn.style.display = 'none'
      if (runNextBtn) runNextBtn.style.display = 'none'
      if (runAllBtn) runAllBtn.style.display = 'none'
      if (hiddenMsg) hiddenMsg.style.display = 'block'
    } else {
      if (runSkillBtn) runSkillBtn.style.display = 'inline-block'
      if (runNextBtn) runNextBtn.style.display = 'inline-block'
      if (runAllBtn) runAllBtn.style.display = 'inline-block'
      if (hiddenMsg) hiddenMsg.style.display = 'none'
    }
  } else {
    banner.style.display = 'none'
    const runSkillBtn = document.getElementById('btn-run-skill')
    const runNextBtn = document.getElementById('btn-run-next')
    const runAllBtn = document.getElementById('btn-run-all')
    const hiddenMsg = document.getElementById('destructive-buttons-hidden')
    if (runSkillBtn) runSkillBtn.style.display = 'inline-block'
    if (runNextBtn) runNextBtn.style.display = 'inline-block'
    if (runAllBtn) runAllBtn.style.display = 'inline-block'
    if (hiddenMsg) hiddenMsg.style.display = 'none'
  }
}

function showKillSwitchBanner(reasonCode) {
  const banner = document.getElementById('kill-switch-banner') || document.createElement('div')
  banner.id = 'kill-switch-banner'
  banner.style.cssText = 'margin-top: 8px; padding: 8px; background: #822; border: 1px solid #a00; border-radius: 4px; font-size: 11px; color: #fff;'
  banner.textContent = 'Execution paused by system safety.'
  
  const connectionSection = document.querySelector('.section')
  if (connectionSection && !document.getElementById('kill-switch-banner')) {
    connectionSection.appendChild(banner)
  }
  
  // Hide execute buttons
  const runSkillBtn = document.getElementById('btn-run-skill')
  const runNextBtn = document.getElementById('btn-run-next')
  const runAllBtn = document.getElementById('btn-run-all')
  if (runSkillBtn) runSkillBtn.style.display = 'none'
  if (runNextBtn) runNextBtn.style.display = 'none'
  if (runAllBtn) runAllBtn.style.display = 'none'
}

function showGuidedRecovery(reason) {
  const recoveryEl = document.getElementById('guided-recovery') || document.createElement('div')
  recoveryEl.id = 'guided-recovery'
  recoveryEl.style.cssText = 'margin-top: 8px; padding: 8px; background: #2a4e2a; border: 1px solid #4a8; border-radius: 4px; font-size: 11px;'
  
  if (reason === 'missing_scopes') {
    recoveryEl.innerHTML = `
      <div style="color: #8f8; margin-bottom: 6px;">Enable safe execution</div>
      <button id="btn-enable-safe-scopes" class="btn-primary btn-small" style="width: 100%;">Enable safe execution</button>
    `
    recoveryEl.querySelector('#btn-enable-safe-scopes').addEventListener('click', async () => {
      await enableSafeScopes()
      recoveryEl.remove()
    })
  } else if (reason === 'needs_reauth_connector') {
    recoveryEl.innerHTML = `
      <div style="color: #8f8; margin-bottom: 6px;">Connector needs re-authentication</div>
      <button id="btn-open-integrations" class="btn-primary btn-small" style="width: 100%;">Open Integrations</button>
    `
    recoveryEl.querySelector('#btn-open-integrations').addEventListener('click', async () => {
      const stored = await getStoredState()
      const baseUrl = getBaseUrl(stored)
      chrome.tabs.create({ url: baseUrl + '/org/' + stored.orgId + '/integrations' })
    })
  }
  
  const connectionSection = document.querySelector('.section')
  if (connectionSection && !document.getElementById('guided-recovery')) {
    connectionSection.appendChild(recoveryEl)
  }
}

async function enableSafeScopes() {
  const stored = await getStoredState()
  if (!stored.deviceToken || !stored.orgId || !stored.deviceId) return
  
  const baseUrl = getBaseUrl(stored)
  try {
    const res = await fetch(baseUrl + '/api/org/' + stored.orgId + '/execution/settings/scopes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + stored.deviceToken,
      },
      credentials: 'omit',
      body: JSON.stringify({
        target: 'device',
        id: stored.deviceId,
        scopesPatch: {
          allowed_planes: ['sidecar'],
          allowed_action_keys: ['comment', 'note', 'message', 'attach_reference', 'repair_drift'],
        },
      }),
    })
    
    if (res.ok) {
      setLastError(null)
      const executeResult = document.getElementById('execute-result')
      if (executeResult) {
        executeResult.textContent = 'Safe execution enabled. Try running again.'
        executeResult.style.display = 'block'
      }
    } else {
      setLastError('Failed to enable scopes')
    }
  } catch (e) {
    setLastError((e && e.message) || 'Failed to enable scopes')
  }
}

function renderRecentSubjects(events) {
  if (!events || events.length === 0) return
  const seen = new Map()
  for (const ev of events) {
    if (ev.subject_type && ev.subject_fingerprint) {
      const key = ev.subject_type + '|' + ev.subject_fingerprint
      if (!seen.has(key)) {
        seen.set(key, { type: ev.subject_type, fingerprint: ev.subject_fingerprint, time: ev.created_at })
      }
    }
  }
  const recent = Array.from(seen.values()).slice(0, 10)
  const container = document.getElementById('recent-subjects')
  const list = document.getElementById('recent-subjects-list')
  if (!container || !list) return
  if (recent.length === 0) {
    container.style.display = 'none'
    return
  }
  container.style.display = 'block'
  list.innerHTML = recent
    .map((s, idx) => {
      const btnId = 'recent-subj-' + idx
      setTimeout(() => {
        const btn = document.getElementById(btnId)
        if (btn) {
          btn.addEventListener('click', () => {
            document.getElementById('subject-type').value = s.type
            document.getElementById('subject-fingerprint').value = s.fingerprint
          })
        }
      }, 0)
      return `<div id="${btnId}" style="padding:4px 6px; margin:2px 0; background:#2a2a4e; border-radius:3px; cursor:pointer; font-size:11px;">
          <span style="color:#8af;">${escapeHtml(s.type)}</span> / <span style="color:#8a8;">${escapeHtml(s.fingerprint.slice(0, 12))}…</span>
          <span style="color:#888; margin-left:6px;">${formatTime(s.time)}</span>
        </div>`
    })
    .join('')
}

function statusPillClass(status) {
  if (status === 'pending') return 'pending'
  if (status === 'executed') return 'executed'
  if (status === 'skipped') return 'skipped'
  if (status === 'blocked') return 'blocked'
  if (status === 'failed') return 'failed'
  return ''
}

function formatTime(createdAt) {
  try {
    const d = new Date(createdAt)
    const now = new Date()
    const diff = (now - d) / 1000
    if (diff < 60) return Math.round(diff) + 's ago'
    if (diff < 3600) return Math.round(diff / 60) + 'm ago'
    return d.toLocaleTimeString()
  } catch (_) {
    return ''
  }
}

function secondsUntil(undoUntil) {
  const u = new Date(undoUntil).getTime()
  const n = Date.now()
  return Math.max(0, Math.ceil((u - n) / 1000))
}

function renderFeed(events) {
  const el = document.getElementById('feed-list')
  if (!el) return
  if (!events || events.length === 0) {
    el.innerHTML = '<div class="feed-event"><span class="feed-summary">No activity yet.</span></div>'
    renderRecentSubjects([])
    return
  }
  el.innerHTML = events
    .map((ev) => {
      const time = formatTime(ev.created_at)
      const pill = statusPillClass(ev.status)
      const pillHtml = pill ? `<span class="feed-pill ${pill}">${ev.status}</span>` : ''
      let undoHtml = ''
      if (ev.status === 'pending' && ev.undo_until && new Date(ev.undo_until) > new Date() && ev.undo_token) {
        const secs = secondsUntil(ev.undo_until)
        undoHtml = `<button type="button" class="feed-undo" data-event-id="${ev.id}" data-undo-token="${ev.undo_token || ''}" data-undo-until="${ev.undo_until || ''}">Undo (${secs}s)</button>`
      }
      return `<div class="feed-event" data-id="${ev.id}"><span class="feed-time">${time}</span><span class="feed-summary">${escapeHtml(ev.human_summary || '')}</span>${pillHtml}${undoHtml ? '<br>' + undoHtml : ''}</div>`
    })
    .join('')
  el.querySelectorAll('.feed-undo').forEach((btn) => {
    btn.addEventListener('click', onUndoClick)
  })
  startUndoCountdown(el)
  renderRecentSubjects(events)
}

function escapeHtml(s) {
  const div = document.createElement('div')
  div.textContent = s
  return div.innerHTML
}

function showSubjectSuggestion(candidate) {
  // Remove existing suggestion UI
  const existing = document.getElementById('subject-suggestion')
  if (existing) existing.remove()
  
  // Create suggestion UI
  const suggestion = document.createElement('div')
  suggestion.id = 'subject-suggestion'
  suggestion.style.cssText = 'margin-top: 8px; padding: 8px; background: #2a4e2a; border: 1px solid #4a8; border-radius: 4px; font-size: 11px;'
  
  const typeLabel = candidate.subject_type === 'ticket' ? 'ticket' : candidate.subject_type === 'thread' ? 'thread' : 'web tab'
  suggestion.innerHTML = `
    <div style="color: #8f8; margin-bottom: 6px;">Suggested subject: ${escapeHtml(typeLabel)}</div>
    <div style="color: #aaa; font-size: 10px; margin-bottom: 6px; word-break: break-all;">${escapeHtml(candidate.subject_fingerprint.slice(0, 48))}…</div>
    <div style="display: flex; gap: 6px; align-items: center;">
      <button id="btn-bind-suggestion" class="btn-primary btn-small" style="flex: 1;">Bind</button>
      <button id="btn-edit-suggestion" class="btn-secondary btn-small" style="flex: 1;">Edit</button>
    </div>
  `
  
  const subjectSection = document.querySelector('.section')
  if (subjectSection) {
    subjectSection.appendChild(suggestion)
    
    // Bind button: auto-bind and show "Bound to this tab"
    document.getElementById('btn-bind-suggestion').addEventListener('click', () => {
      onBindToTab()
      suggestion.remove()
    })
    
    // Edit button: just remove suggestion, let user edit manually
    document.getElementById('btn-edit-suggestion').addEventListener('click', () => {
      suggestion.remove()
    })
  }
  
  // Make "Run all safe steps" prominent when suggestion shown
  getStoredState().then((stored) => {
    const runAllBtn = document.getElementById('btn-run-all')
    if (runAllBtn && !stored.activeBinding) {
      runAllBtn.className = 'btn-primary'
      runAllBtn.style.width = '100%'
      runAllBtn.style.marginTop = '8px'
    }
  })
}

function startUndoCountdown(container) {
  if (undoCountdownTimer) clearInterval(undoCountdownTimer)
  undoCountdownTimer = setInterval(() => {
    const el = document.getElementById('feed-list')
    if (!el) return
    el.querySelectorAll('.feed-undo').forEach((btn) => {
      const until = btn.getAttribute('data-undo-until')
      if (!until) return
      const secs = secondsUntil(until)
      if (secs <= 0) {
        btn.textContent = 'Expired'
        btn.disabled = true
        return
      }
      btn.textContent = 'Undo (' + secs + 's)'
    })
  }, 1000)
}

async function fetchFeed() {
  const stored = await getStoredState()
  if (!stored.deviceToken || !stored.baseUrl) return
  const baseUrl = getBaseUrl(stored)
  try {
    const res = await fetch(baseUrl + '/api/sidecar/feed', {
      headers: { Authorization: 'Bearer ' + stored.deviceToken },
      credentials: 'omit',
    })
    if (!res.ok) return
    const data = await res.json()
    if (data.events) renderFeed(data.events)
  } catch (_) {}
}

async function onUndoClick(e) {
  const btn = e.target
  const eventId = btn.getAttribute('data-event-id')
  const undoToken = btn.getAttribute('data-undo-token')
  if (!eventId || !undoToken) return
  const stored = await getStoredState()
  if (!stored.deviceToken || !stored.baseUrl) return
  btn.disabled = true
  btn.textContent = '…'
  try {
    const res = await fetch(getBaseUrl(stored) + '/api/sidecar/undo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + stored.deviceToken },
      credentials: 'omit',
      body: JSON.stringify({ event_id: eventId, undo_token: undoToken }),
    })
    const data = await res.json()
    if (data.cancelled) {
      btn.textContent = 'Cancelled'
      fetchFeed()
    } else {
      btn.textContent = data.error || 'Failed'
      btn.disabled = false
    }
  } catch (_) {
    btn.textContent = 'Failed'
    btn.disabled = false
  }
}

function startFeedPoll() {
  if (feedPollTimer) clearInterval(feedPollTimer)
  fetchFeed()
  feedPollTimer = setInterval(fetchFeed, FEED_POLL_MS)
}

async function initConsole(stored) {
  renderConnectionStatus(stored)
  startFeedPoll()
  if (stored.sidecarLastState) {
    renderStateSummary(stored.sidecarLastState)
    renderCounts(stored.sidecarLastState)
    if (stored.sidecarLastState.guardianMode) {
      updateGuardianBanner(stored.sidecarLastState.guardianMode)
    }
  }
  if (stored.activeBinding) {
    const el = document.getElementById('bound-info')
    el.style.display = 'block'
    const lastDecision = stored.lastExecutionDecision || null
    const lastDecisionTime = stored.lastExecutionDecisionTime || null
    let info =
      'Bound: ' +
      stored.activeBinding.subjectType +
      ' / ' +
      (stored.activeBinding.subjectFingerprint || '').slice(0, 8) +
      '… · tab_context: ' +
      (stored.activeBinding.tab_context_hash || '').slice(0, 12) +
      '…'
    if (lastDecision && lastDecisionTime) {
      info += ' · Last: ' + lastDecision + ' (' + formatTime(lastDecisionTime) + ')'
    }
    el.textContent = info
    document.getElementById('subject-type').value = stored.activeBinding.subjectType || ''
    document.getElementById('subject-fingerprint').value = stored.activeBinding.subjectFingerprint || ''
  }
  if (stored.sidecarCurrentSubject) {
    document.getElementById('subject-type').value = stored.sidecarCurrentSubject.subjectType || ''
    document.getElementById('subject-fingerprint').value = stored.sidecarCurrentSubject.subjectFingerprint || ''
  }
  
  // AUTO-SUGGEST SUBJECT: Show suggested subject when no binding exists
  if (!stored.activeBinding && !stored.sidecarCurrentSubject) {
    requestSubjectCandidates().then((candidates) => {
      if (candidates && candidates.length > 0) {
        const candidate = candidates[0] // Use first candidate
        const suggestionKey = 'suggestion_' + candidate.subject_fingerprint.slice(0, 16)
        
        // Check if suggestion was already shown (TTL: 10 min)
        chrome.storage.local.get([suggestionKey], (r) => {
          const cached = r[suggestionKey]
          const now = Date.now()
          if (cached && cached.expiresAt > now) {
            // Use cached suggestion
            document.getElementById('subject-type').value = cached.subject_type || ''
            document.getElementById('subject-fingerprint').value = cached.subject_fingerprint || ''
            showSubjectSuggestion(cached)
          } else {
            // Show new suggestion
            document.getElementById('subject-type').value = candidate.subject_type || ''
            document.getElementById('subject-fingerprint').value = candidate.subject_fingerprint || ''
            showSubjectSuggestion(candidate)
            
            // Cache suggestion (10 min TTL)
            chrome.storage.local.set({
              [suggestionKey]: {
                ...candidate,
                expiresAt: now + 10 * 60 * 1000,
              },
            })
          }
        })
      }
    }).catch(() => {
      // Best-effort; fallback to manual entry
    })
  }
  
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].id) {
      chrome.storage.local.get(['sidecar_tab_default_' + tabs[0].id], (r) => {
        const def = r['sidecar_tab_default_' + tabs[0].id]
        if (def && !stored.activeBinding && !stored.sidecarCurrentSubject) {
          document.getElementById('subject-type').value = def.subjectType || ''
          document.getElementById('subject-fingerprint').value = def.fingerprint || ''
        }
      })
    }
  })
}

async function init() {
  const stored = await getStoredState()
  
  // Resume pairing state if panel was closed mid-pairing
  if (stored.pairingState && stored.pairingState.pairing) {
    const elapsed = Date.now() - stored.pairingState.startedAt
    if (elapsed < 60000) { // Less than 60s elapsed
      // Resume pairing
      showView('view-pair')
      const errEl = document.getElementById('pair-error')
      if (stored.pairingState.lastErrorCode) {
        errEl.textContent = 'Pairing in progress...'
        errEl.style.display = 'block'
      }
      // Retry pairing
      setTimeout(() => onPair(), 500)
      return
    } else {
      // Clear stale pairing state
      chrome.storage.local.set({ pairingState: null })
    }
  }
  
  if (!stored.deviceToken) {
    showView('view-pair')
    return
  }
  showView('view-console')
  initConsole(stored)
}

document.getElementById('btn-pair').addEventListener('click', onPair)
document.getElementById('btn-run-skill').addEventListener('click', onRunSkill)
document.getElementById('btn-run-next').addEventListener('click', onRunNext)
document.getElementById('btn-run-all').addEventListener('click', onRunAll)
document.getElementById('btn-stop').addEventListener('click', () => {
  stopRequested = true
  document.getElementById('btn-stop').style.display = 'none'
  setCurrentTask(null)
})
document.getElementById('btn-continue').addEventListener('click', onContinue)
document.getElementById('btn-open-login').addEventListener('click', onOpenLogin)
document.getElementById('btn-retry-stream').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'RETRY_STREAM' }).catch(() => {})
})
document.getElementById('btn-save-subject').addEventListener('click', onSaveSubject)
document.getElementById('btn-bind-tab').addEventListener('click', onBindToTab)
document.getElementById('btn-save-default-tab').addEventListener('click', onSaveDefaultForTab)
const reconnectBtnEl = document.getElementById('btn-reconnect')
if (reconnectBtnEl) {
  reconnectBtnEl.addEventListener('click', onReconnect)
}

document.getElementById('btn-copy').addEventListener('click', async () => {
  const stored = await getStoredState()
  const { orgId, deviceId, baseUrl } = stored
  const data = stored.sidecarLastState
  const params = new URLSearchParams()
  if (orgId) params.set('org', orgId)
  if (deviceId) params.set('device', deviceId)
  if (data?.states?.[0]) {
    params.set('plan', (data.states[0].subject?.type || 'task') + '|' + (data.states[0].subject?.fingerprint || ''))
  }
  const link = 'executionos://resume?' + params.toString()
  await navigator.clipboard.writeText(link)
})

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'PANEL_STATE_UPDATE') {
    const data = msg.payload
    if (data && data.unauthorized) {
      renderConnectionStatus({ sseUnauthorized: true })
      return
    }
    if (data) {
      renderStateSummary(data)
      renderCounts(data)
      if (data.guardianMode) {
        updateGuardianBanner(data.guardianMode)
      }
    }
  }
})

init()
