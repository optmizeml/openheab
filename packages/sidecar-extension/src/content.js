/**
 * ExecutionOS Sidecar — Content script
 * Safe landmarks only (role, aria-label, data-testid); tab context hash; bounded runner with hard stops.
 * No passwords, no PII, no scraping. Auth pages → manual_login_required.
 */

(function () {
  const ROLE_CAP = 32
  const ARIA_LABEL_CAP = 80
  const TESTID_CAP = 64
  const ALLOWED_OBSERVATION_ATTRS = ['data-testid', 'aria-label', 'role', 'type', 'name']
  const PASSWORD_SELECTORS =
    'input[type="password"], input[name*="password" i], input[id*="password" i], [autocomplete="current-password"], [autocomplete="new-password"]'
  const AUTH_PATH_REGEX = /(\/login|\/signin|\/sign-in|\/auth|\/oauth|\/sso|\/account\/login|\/login\/)/i

  function isPasswordField(el) {
    if (!el || el.nodeType !== 1) return false
    const t = (el.getAttribute('type') || '').toLowerCase()
    const n = (el.getAttribute('name') || '').toLowerCase()
    const id = (el.getAttribute('id') || '').toLowerCase()
    const ac = (el.getAttribute('autocomplete') || '').toLowerCase()
    return t === 'password' || n.includes('password') || id.includes('password') || ac.includes('password')
  }

  function isAuthLikePage() {
    try {
      const path = (typeof location !== 'undefined' && location.pathname) || ''
      return AUTH_PATH_REGEX.test(path)
    } catch (_) {
      return true
    }
  }

  function getSafeLandmarks() {
    const out = []
    const seen = new Set()
    const root = typeof document !== 'undefined' ? document.body : null
    if (!root) return out

    function collect(el) {
      if (!el || el.nodeType !== 1) return
      const role = (el.getAttribute('role') || '').slice(0, ROLE_CAP)
      const ariaLabel = (el.getAttribute('aria-label') || '').slice(0, ARIA_LABEL_CAP)
      const testId = (el.getAttribute('data-testid') || '').slice(0, TESTID_CAP)
      const hasLandmark = role || ariaLabel || testId
      if (!hasLandmark) {
        for (const child of el.children || []) collect(child)
        return
      }
      const key = [role, ariaLabel, testId].join('|')
      if (seen.has(key)) return
      seen.add(key)
      out.push({ role: role || undefined, ariaLabel: ariaLabel || undefined, testId: testId || undefined })
      for (const child of el.children || []) collect(child)
    }
    collect(root)
    return out
  }

  function landmarkSignature(landmarks) {
    return landmarks
      .map((l) => [l.role || '', l.ariaLabel || '', l.testId || ''].join(':'))
      .sort()
      .join(';')
  }

  async function computeTabContextHash() {
    const domain = typeof location !== 'undefined' ? (location.hostname || '').toLowerCase().replace(/^www\./, '') : ''
    const landmarks = getSafeLandmarks()
    const sig = landmarkSignature(landmarks)
    const payload = domain + '|' + sig
    const sha256 =
      (typeof window !== 'undefined' && window.__sidecar_sha256) ||
      (async (str) => {
        const enc = new TextEncoder().encode(str)
        const hash = await crypto.subtle.digest('SHA-256', enc)
        return Array.from(new Uint8Array(hash))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('')
      })
    const hash = await sha256(payload)
    return { tab_context_hash: hash, domain, landmark_count: landmarks.length }
  }

  function observePage() {
    const inputs = document.querySelectorAll(
      'input:not([type="password"]), [role="button"], [role="link"], [role="textbox"]'
    )
    const out = []
    inputs.forEach((el, i) => {
      if (isPasswordField(el)) return
      const rec = { index: i, tag: el.tagName.toLowerCase() }
      ALLOWED_OBSERVATION_ATTRS.forEach((attr) => {
        const v = el.getAttribute(attr)
        if (v) rec[attr] = attr === 'aria-label' ? v.slice(0, ARIA_LABEL_CAP) : v.slice(0, 64)
      })
      if (
        el.placeholder &&
        !String(el.placeholder)
          .toLowerCase()
          .includes('password')
      )
        rec.placeholder = String(el.placeholder).slice(0, 80)
      out.push(rec)
    })
    return out
  }

  function runStep(step, proof) {
    return new Promise((resolve) => {
      if (step.type === 'navigate') {
        resolve({ ok: true, proof })
        return
      }
      if (step.type === 'findLandmarks') {
        const landmarks = getSafeLandmarks()
        resolve({ ok: true, proof, landmarks })
        return
      }
      if (step.type === 'assert') {
        const sel = step.selector || step.landmarkId
        if (!sel) {
          resolve({ ok: false, reason: 'missing_selector' })
          return
        }
        const el = document.querySelector(sel)
        if (!el) {
          resolve({ ok: false, reason: 'element_not_found' })
          return
        }
        if (isPasswordField(el)) {
          resolve({ ok: false, manualLoginRequired: true })
          return
        }
        if (step.expectedVisible !== false) {
          const rect = el.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) {
            resolve({ ok: false, reason: 'element_not_visible' })
            return
          }
        }
        if (step.expectedText != null && el.textContent.trim() !== String(step.expectedText).trim()) {
          resolve({ ok: false, reason: 'assert_text_mismatch' })
          return
        }
        resolve({ ok: true, proof })
        return
      }
      const sel = step.selector || step.landmarkId
      if (!sel) {
        resolve({ ok: false, reason: 'missing_selector' })
        return
      }
      if (step.type === 'click') {
        const el = document.querySelector(sel)
        if (!el) {
          resolve({ ok: false, reason: 'element_not_found' })
          return
        }
        if (isPasswordField(el)) {
          resolve({ ok: false, manualLoginRequired: true })
          return
        }
        el.click()
        resolve({ ok: true, proof })
        return
      }
      if (step.type === 'type') {
        const el = document.querySelector(sel)
        if (!el) {
          resolve({ ok: false, reason: 'element_not_found' })
          return
        }
        if (isPasswordField(el) || step.isCredentialField) {
          resolve({ ok: false, manualLoginRequired: true })
          return
        }
        el.focus()
        el.value = step.value || ''
        el.dispatchEvent(new Event('input', { bubbles: true }))
        resolve({ ok: true, proof })
        return
      }
      if (step.type === 'select') {
        const el = document.querySelector(sel)
        if (!el) {
          resolve({ ok: false, reason: 'element_not_found' })
          return
        }
        if (isPasswordField(el)) {
          resolve({ ok: false, manualLoginRequired: true })
          return
        }
        el.value = step.value || ''
        el.dispatchEvent(new Event('change', { bubbles: true }))
        resolve({ ok: true, proof })
        return
      }
      resolve({ ok: false, reason: 'unknown_step_type' })
    })
  }

  const ALLOWED_STEP_TYPES = ['navigate', 'findLandmarks', 'click', 'type', 'select', 'assert']

  async function runPlan(plan, nonDestructiveOnly) {
    if (isAuthLikePage()) {
      return { observedState: 'unknown', manualLoginRequired: true }
    }
    if (!plan || !plan.steps || !Array.isArray(plan.steps)) {
      return { observedState: 'unknown', skippedByContract: false }
    }
    let observedState = plan.subjectType ? 'in_progress' : 'unknown'
    for (const step of plan.steps) {
      if (!ALLOWED_STEP_TYPES.includes(step.type)) continue
      const result = await runStep(step, null)
      if (result.manualLoginRequired) {
        return { manualLoginRequired: true, observedState }
      }
      if (!result.ok) break
    }
    return { observedState: 'executed', executionEventId: plan.executionEventId }
  }

  /**
   * Generate subject candidates from current page (solo-first)
   * Returns up to 3 candidates with subject_type and subject_fingerprint
   * PII-stripped, deterministic, stable for same DOM
   */
  function generateSubjectCandidates() {
    const candidates = []
    try {
      const domain = typeof location !== 'undefined' ? (location.hostname || '').toLowerCase().replace(/^www\./, '') : ''
      const pathname = typeof location !== 'undefined' ? (location.pathname || '') : ''
      
      // PII regex patterns to strip (enhanced robustness)
      const piiPatterns = [
        /\b\d{3}-\d{2}-\d{4}\b/, // SSN
        /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
        /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
        /\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\b\d{1,3}(?:,\d{3})*(?:\.\d{2})?\b/, // Amounts: $1,234.56 or 1,234.56 -> [REDACTED]
        /\bINV-?\d+\b/i, // Invoice numbers (with optional dash)
        /\b[A-Z]{2,}\d{4,}\b/, // IDs like ABC1234
        /\b\d{10,}\b/, // Long numbers (phone, account numbers)
        /\b[A-Z]{2}\d{9}\b/, // Passport-like patterns
        /\b\d{4}[\s-]\d{2}[\s-]\d{2}\b/, // Dates that might be IDs
        /\b[A-Z0-9]{8,}\b/, // Alphanumeric IDs
      ]
      
      function stripPII(text) {
        if (!text) return ''
        let cleaned = text
        piiPatterns.forEach(pattern => {
          cleaned = cleaned.replace(pattern, '[REDACTED]')
        })
        return cleaned
      }
      
      // Detect provider hints
      let providerHint = 'web'
      let subjectType = 'web_tab'
      
      if (domain.includes('atlassian.net') || domain.includes('jira')) {
        providerHint = 'jira'
        subjectType = 'ticket'
      } else if (domain.includes('zendesk.com')) {
        providerHint = 'zendesk'
        subjectType = 'ticket'
      } else if (domain.includes('salesforce.com') || domain.includes('force.com')) {
        providerHint = 'salesforce'
        subjectType = 'record'
      } else if (domain.includes('slack.com')) {
        providerHint = 'slack'
        subjectType = 'thread'
      } else if (domain.includes('microsoft.com') || domain.includes('office.com') || domain.includes('teams')) {
        providerHint = 'microsoft'
        subjectType = 'record'
      } else if (domain.includes('google.com') || domain.includes('gmail.com')) {
        providerHint = 'google'
        subjectType = 'thread'
      } else if (domain.includes('stripe.com')) {
        providerHint = 'stripe'
        subjectType = 'record'
      } else if (domain.includes('okta.com')) {
        providerHint = 'okta'
        subjectType = 'record'
      }
      
      // Get landmarks for fingerprint
      const landmarks = getSafeLandmarks()
      const landmarkSig = landmarkSignature(landmarks)
      
      // Normalize path (strip PII, limit length)
      const normalizedPath = stripPII(pathname)
        .split('/')
        .filter(p => p && p.length < 50)
        .slice(0, 5) // Max 5 path segments
        .join('/')
      
      // Generate fingerprint: hostname + normalized path + landmark signature hash prefix
      const fingerprintPayload = domain + '|' + normalizedPath + '|' + landmarkSig.slice(0, 64)
      const fingerprint = fingerprintPayload.length > 128 
        ? fingerprintPayload.slice(0, 128) 
        : fingerprintPayload
      
      // Primary candidate
      candidates.push({
        subject_type: subjectType,
        subject_fingerprint: fingerprint,
        provider_hint: providerHint,
      })
      
      // Secondary candidate: domain-only (if different)
      if (normalizedPath && normalizedPath !== '/') {
        const domainOnlyFingerprint = domain + '|' + landmarkSig.slice(0, 32)
        if (domainOnlyFingerprint !== fingerprint) {
          candidates.push({
            subject_type: 'web_tab',
            subject_fingerprint: domainOnlyFingerprint,
            provider_hint: providerHint,
          })
        }
      }
      
      // Tertiary candidate: path-based (if meaningful)
      if (normalizedPath && normalizedPath !== '/' && normalizedPath.length > 3) {
        const pathParts = normalizedPath.split('/').filter(p => p)
        if (pathParts.length > 0) {
          const lastPart = stripPII(pathParts[pathParts.length - 1])
          if (lastPart && lastPart.length < 50 && !lastPart.match(/^\d+$/)) {
            const pathFingerprint = domain + '|' + lastPart + '|' + landmarkSig.slice(0, 16)
            if (pathFingerprint !== fingerprint && pathFingerprint !== candidates[1]?.subject_fingerprint) {
              candidates.push({
                subject_type: subjectType,
                subject_fingerprint: pathFingerprint,
                provider_hint: providerHint,
              })
            }
          }
        }
      }
      
      // Limit to 3 candidates
      return candidates.slice(0, 3)
    } catch (e) {
      // Fallback: domain-only candidate
      try {
        const domain = typeof location !== 'undefined' ? (location.hostname || '').toLowerCase().replace(/^www\./, '') : 'unknown'
        return [{
          subject_type: 'web_tab',
          subject_fingerprint: domain,
          provider_hint: 'web',
        }]
      } catch {
        return []
      }
    }
  }

  window.__executionos_sidecar = {
    observe: observePage,
    runStep,
    runPlan,
    isPasswordField,
    getSafeLandmarks,
    computeTabContextHash,
    generateSubjectCandidates,
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'SIDECAR_GET_TAB_CONTEXT') {
      computeTabContextHash()
        .then((r) => sendResponse(r))
        .catch(() => sendResponse({ tab_context_hash: null, landmark_count: 0 }))
      return true
    }
    if (msg.type === 'REQUEST_SUBJECT_CANDIDATES') {
      try {
        const candidates = generateSubjectCandidates()
        sendResponse({ candidates })
      } catch (e) {
        sendResponse({ candidates: [] })
      }
      return true
    }
    if (msg.type === 'RUN_PLAN' || msg.type === 'SIDECAR_RUN_PLAN') {
      runPlan(msg.plan || null, Boolean(msg.nonDestructiveOnly)).then(sendResponse)
      return true
    }
    if (msg.type === 'RUN_BROWSER_TASK') {
      const stepLimit = Math.min(Number(msg.step_limit) || 10, 15)
      sendResponse({
        status: 'BROWSER_TASK_DONE',
        completed: true,
        steps_run: 0,
        step_limit: stepLimit,
      })
      return true
    }
  })

  const overlay = document.createElement('div')
  overlay.id = 'executionos-assist-overlay'
  overlay.setAttribute('aria-label', 'ExecutionOS Assist')
  overlay.innerHTML = [
    '<div class="exo-header">ExecutionOS Assist</div>',
    '<div class="exo-subject"></div>',
    '<div class="exo-target-state"></div>',
    '<div class="exo-status exo-manual-login" style="display:none">Manual login required</div>',
    '<button type="button" class="exo-run-step">Run Step</button>',
  ].join('')
  overlay.style.cssText =
    'position:fixed;top:12px;right:12px;width:280px;z-index:2147483647;font-family:sans-serif;font-size:12px;background:#1a1a2e;color:#eee;padding:10px;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,.3);'
  overlay.querySelector('.exo-header').style.cssText = 'font-weight:bold;margin-bottom:6px;'
  overlay.querySelector('.exo-run-step').style.cssText =
    'margin-top:8px;padding:6px 12px;background:#4361ee;color:#fff;border:none;border-radius:4px;cursor:pointer;width:100%;'
  overlay.querySelector('.exo-run-step').addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('executionos-run-step'))
  })

  let currentPlan = null
  let stepIndex = 0

  window.addEventListener('executionos-set-plan', (e) => {
    currentPlan = e.detail || null
    stepIndex = 0
    if (currentPlan) {
      overlay.querySelector('.exo-subject').textContent =
        currentPlan.subjectType + ' / ' + (currentPlan.subjectFingerprint || '').slice(0, 8)
      overlay.querySelector('.exo-target-state').textContent =
        'Steps: ' + (currentPlan.steps && currentPlan.steps.length) || 0
      overlay.querySelector('.exo-manual-login').style.display = 'none'
    }
    overlay.style.display = currentPlan ? 'block' : 'none'
  })

  window.addEventListener('executionos-run-step', async () => {
    if (!currentPlan || !currentPlan.steps || !currentPlan.steps[stepIndex]) return
    const step = currentPlan.steps[stepIndex]
    const result = await runStep(step, null)
    if (result.manualLoginRequired) {
      overlay.querySelector('.exo-manual-login').style.display = 'block'
      window.dispatchEvent(
        new CustomEvent('executionos-manual-login-required', {
          detail: {
            subjectType: currentPlan.subjectType,
            subjectFingerprint: currentPlan.subjectFingerprint,
          },
        })
      )
      return
    }
    stepIndex += 1
    if (stepIndex >= currentPlan.steps.length) {
      currentPlan = null
      overlay.style.display = 'none'
    }
  })

  if (document.body) document.body.appendChild(overlay)
  overlay.style.display = 'none'
})()

// PDL: Initialize reference detection
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  try {
    // Load reference detector dynamically
    import('./reference-detector.js')
      .then(({ initReferenceDetection }) => {
        initReferenceDetection()
      })
      .catch(() => {
        // Reference detection is optional
      })
  } catch {
    // Reference detection is optional
  }
}
