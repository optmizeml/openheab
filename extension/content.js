/**
 * ExecuteOS Local Operator - Content Script
 * 
 * Runs in page context, can access DOM but not page's JavaScript context
 * Communicates with background worker and injected script
 */

let connectionStatus = 'disconnected'
let currentAction = null
let actionObserver = null

// Listen for messages from background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.type) {
    case 'execute_action':
      handleAction(message.action).then(sendResponse)
      return true // Keep channel open for async response
      
    case 'cancel_action':
      cancelAction()
      sendResponse({ success: true })
      break
      
    case 'pause_action':
      pauseAction()
      sendResponse({ success: true })
      break
      
    case 'resume_action':
      resumeAction()
      hideTakeOverUI() // PHASE 2: Hide overlay on resume
      sendResponse({ success: true })
      break
      
    case 'connection_status':
      connectionStatus = message.status
      updateUI()
      break
  }
})

// Inject script into page context
function injectScript() {
  const script = document.createElement('script')
  script.src = chrome.runtime.getURL('injected.js')
  script.onload = function() {
    this.remove()
  }
  ;(document.head || document.documentElement).appendChild(script)
}

// Inject on page load
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectScript)
} else {
  injectScript()
}

// Handle action execution
async function handleAction(action) {
  console.log('Content script handling action:', action)
  
  currentAction = action
  
  try {
    // Check for CAPTCHA/2FA before executing
    const captchaCheck = await checkForCaptchaOr2FA()
    if (captchaCheck.detected) {
      return {
        success: false,
        requiresAssist: true,
        assistMessage: captchaCheck.message,
        proof: {
          actionId: action.stepId,
          timestamp: new Date().toISOString(),
          captchaDetected: true,
        },
      }
    }
    
    // Check risk level and require approval if needed
    if (action.riskLevel === 'high' && !action.approved) {
      return {
        success: false,
        requiresApproval: true,
        approvalMessage: getApprovalMessage(action),
        proof: {
          actionId: action.stepId,
          timestamp: new Date().toISOString(),
          approvalRequired: true,
        },
      }
    }
    
    // Execute action via injected script
    const result = await executeActionInPage(action)
    
    // Generate proof
    const proof = await generateProof(action, result)
    
    // PHASE 2: Log action execution
    logAction(action, result)
    
    return {
      success: result.success,
      result: result.result,
      error: result.error,
      proof,
    }
  } catch (error) {
    console.error('Action execution failed:', error)
    return {
      success: false,
      error: error.message,
      proof: {
        actionId: action.stepId,
        timestamp: new Date().toISOString(),
        error: error.message,
      },
    }
  } finally {
    currentAction = null
  }
}

// Execute action in page context
function executeActionInPage(action) {
  return new Promise((resolve) => {
    // Send message to injected script
    window.postMessage({
      type: 'execute_action',
      action: action,
      source: 'executeos-content',
    }, '*')
    
    // Listen for response
    const listener = (event) => {
      if (event.data.type === 'action_result' && event.data.stepId === action.stepId) {
        window.removeEventListener('message', listener)
        resolve(event.data.result)
      }
    }
    
    window.addEventListener('message', listener)
    
    // Timeout
    setTimeout(() => {
      window.removeEventListener('message', listener)
      resolve({
        success: false,
        error: 'Action timeout',
      })
    }, action.timeout || 30000)
  })
}

// PHASE 2: Enhanced CAPTCHA/2FA detection with "Take Over" trigger
async function checkForCaptchaOr2FA() {
  const domSnapshot = document.documentElement.outerHTML
  const lowerDom = domSnapshot.toLowerCase()
  
  // Enhanced CAPTCHA detection patterns
  const captchaPatterns = [
    /recaptcha/i,
    /hcaptcha/i,
    /captcha/i,
    /g-recaptcha/i,
    /data-sitekey/i,
    /iframe[^>]*recaptcha/i,
    /challenge/i,
  ]
  
  for (const pattern of captchaPatterns) {
    if (pattern.test(lowerDom)) {
      // Show "Take Over" UI
      showTakeOverUI('CAPTCHA detected. Please complete it manually, then click "Resume" in ExecuteOS.')
      
      return {
        detected: true,
        message: 'CAPTCHA detected. Please complete it manually, then click "Resume" in ExecuteOS.',
        type: 'captcha',
        requiresTakeOver: true,
      }
    }
  }
  
  // Enhanced 2FA detection patterns
  const twoFactorPatterns = [
    /verification code/i,
    /two.?factor/i,
    /2fa/i,
    /authenticator/i,
    /sms code/i,
    /enter code/i,
    /verification number/i,
    /security code/i,
  ]
  
  for (const pattern of twoFactorPatterns) {
    if (pattern.test(lowerDom)) {
      // Check for input fields that match
      const inputs = document.querySelectorAll('input[type="tel"], input[type="text"], input[type="number"]')
      for (const input of inputs) {
        const placeholder = input.getAttribute('placeholder')?.toLowerCase() || ''
        const label = input.closest('label')?.textContent?.toLowerCase() || ''
        if (pattern.test(placeholder) || pattern.test(label)) {
          // Show "Take Over" UI
          showTakeOverUI('2FA code required. Please enter your code, then click "Resume" in ExecuteOS.')
          
          return {
            detected: true,
            message: '2FA code required. Please enter your code, then click "Resume" in ExecuteOS.',
            type: '2fa',
            requiresTakeOver: true,
          }
        }
      }
    }
  }
  
  return { detected: false }
}

// PHASE 2: Show "Take Over" UI overlay
function showTakeOverUI(message) {
  // Remove existing overlay if any
  const existing = document.getElementById('executeos-takeover-overlay')
  if (existing) {
    existing.remove()
  }
  
  // Create overlay
  const overlay = document.createElement('div')
  overlay.id = 'executeos-takeover-overlay'
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.7);
    z-index: 999999;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  `
  
  const card = document.createElement('div')
  card.style.cssText = `
    background: white;
    padding: 24px;
    border-radius: 8px;
    max-width: 400px;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  `
  
  const title = document.createElement('h3')
  title.textContent = 'ExecuteOS - Action Paused'
  title.style.cssText = 'margin: 0 0 12px 0; font-size: 18px; font-weight: 600;'
  
  const text = document.createElement('p')
  text.textContent = message
  text.style.cssText = 'margin: 0 0 16px 0; color: #666; line-height: 1.5;'
  
  const resumeButton = document.createElement('button')
  resumeButton.textContent = 'Resume Execution'
  resumeButton.style.cssText = `
    background: #007bff;
    color: white;
    border: none;
    padding: 10px 20px;
    border-radius: 4px;
    cursor: pointer;
    font-size: 14px;
    font-weight: 500;
  `
  resumeButton.onclick = () => {
    overlay.remove()
    // Notify background script to resume
    chrome.runtime.sendMessage({
      type: 'resume_after_takeover',
    })
  }
  
  card.appendChild(title)
  card.appendChild(text)
  card.appendChild(resumeButton)
  overlay.appendChild(card)
  document.body.appendChild(overlay)
}

// PHASE 2: Hide "Take Over" UI
function hideTakeOverUI() {
  const overlay = document.getElementById('executeos-takeover-overlay')
  if (overlay) {
    overlay.remove()
  }
}

// Get approval message
function getApprovalMessage(action) {
  switch (action.type) {
    case 'submit':
      return `This will submit a form on ${window.location.hostname}. Continue?`
    case 'click':
      if (action.selector) {
        return `This will click "${action.selector}" on ${window.location.hostname}. Continue?`
      }
      return `This will perform an action on ${window.location.hostname}. Continue?`
    default:
      return `This action requires approval. Continue?`
  }
}

// PHASE 2: Enhanced proof pack generation (screenshot + DOM snapshot hash each step)
async function generateProof(action, result) {
  const proof = {
    actionId: action.stepId,
    timestamp: new Date().toISOString(),
    url: window.location.href,
    title: document.title,
    idempotencyKey: action.idempotencyKey,
  }
  
  // Take screenshot (MANDATORY for proof)
  try {
    const screenshot = await takeScreenshot()
    if (screenshot) {
      proof.screenshot = screenshot
      proof.screenshotHash = await hashStringSHA256(screenshot)
    }
  } catch (error) {
    console.warn('Failed to take screenshot:', error)
    // Screenshot is mandatory - mark proof as incomplete
    proof.screenshotMissing = true
  }
  
  // Get DOM snapshot (MANDATORY for proof)
  try {
    const domSnapshot = getDOMSnapshot()
    if (domSnapshot) {
      proof.domSnapshot = domSnapshot
      proof.domHash = await hashStringSHA256(domSnapshot)
      proof.domSnapshotPreview = domSnapshot.substring(0, 1000) // First 1000 chars
    }
  } catch (error) {
    console.warn('Failed to get DOM snapshot:', error)
    // DOM snapshot is mandatory - mark proof as incomplete
    proof.domSnapshotMissing = true
  }
  
  // Add result-specific proof
  if (result.success) {
    proof.resultUrl = window.location.href
    proof.resultTitle = document.title
  }
  
  // Add CAPTCHA/2FA detection
  const captchaCheck = await checkForCaptchaOr2FA()
  if (captchaCheck.detected) {
    proof.captchaDetected = captchaCheck.type === 'captcha'
    proof.twoFactorDetected = captchaCheck.type === '2fa'
  }
  
  return proof
}

// PHASE 2: SHA-256 hash (more secure than simple hash)
async function hashStringSHA256(str) {
  const encoder = new TextEncoder()
  const data = encoder.encode(str)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

// Take screenshot (via injected script)
function takeScreenshot() {
  return new Promise((resolve) => {
    window.postMessage({
      type: 'take_screenshot',
      source: 'executeos-content',
    }, '*')
    
    const listener = (event) => {
      if (event.data.type === 'screenshot_result' && event.data.source === 'executeos-injected') {
        window.removeEventListener('message', listener)
        resolve(event.data.screenshot)
      }
    }
    
    window.addEventListener('message', listener)
    
    setTimeout(() => {
      window.removeEventListener('message', listener)
      resolve(null)
    }, 5000)
  })
}

// Get DOM snapshot
function getDOMSnapshot() {
  return document.documentElement.outerHTML
}

// Hash string (simple hash for proof)
function hashString(str) {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i)
    hash = ((hash << 5) - hash) + char
    hash = hash & hash // Convert to 32bit integer
  }
  return hash.toString(36)
}

// Cancel action
function cancelAction() {
  if (currentAction) {
    window.postMessage({
      type: 'cancel_action',
      stepId: currentAction.stepId,
      source: 'executeos-content',
    }, '*')
    currentAction = null
  }
}

// Pause action
function pauseAction() {
  if (currentAction) {
    window.postMessage({
      type: 'pause_action',
      stepId: currentAction.stepId,
      source: 'executeos-content',
    }, '*')
  }
}

// Resume action
function resumeAction() {
  if (currentAction) {
    window.postMessage({
      type: 'resume_action',
      stepId: currentAction.stepId,
      source: 'executeos-content',
    }, '*')
  }
}

// PHASE 2: Enhanced UI indicators and logs
function updateUI() {
  // Remove existing indicator if any
  const existing = document.getElementById('executeos-status-indicator')
  if (existing) {
    existing.remove()
  }
  
  // Only show if connected
  if (connectionStatus === 'connected') {
    const indicator = document.createElement('div')
    indicator.id = 'executeos-status-indicator'
    indicator.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      background: #10b981;
      color: white;
      padding: 8px 16px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
      z-index: 999998;
      display: flex;
      align-items: center;
      gap: 8px;
    `
    
    const dot = document.createElement('span')
    dot.style.cssText = 'width: 8px; height: 8px; background: white; border-radius: 50%; display: inline-block;'
    
    const text = document.createElement('span')
    text.textContent = 'Local Operator Connected'
    
    indicator.appendChild(dot)
    indicator.appendChild(text)
    document.body.appendChild(indicator)
    
    // Log connection status
    console.log('[ExecuteOS] Local Operator Connected')
  } else {
    // Log disconnection
    console.log('[ExecuteOS] Local Operator Disconnected')
  }
}

// PHASE 2: Log action execution
function logAction(action, result) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    action: action.type,
    selector: action.selector,
    success: result.success,
    error: result.error,
  }
  
  console.log('[ExecuteOS] Action executed:', logEntry)
  
  // Store in extension storage for debugging
  chrome.storage.local.get(['actionLogs'], (data) => {
    const logs = data.actionLogs || []
    logs.push(logEntry)
    // Keep only last 100 logs
    if (logs.length > 100) {
      logs.shift()
    }
    chrome.storage.local.set({ actionLogs: logs })
  })
}

// Initialize
updateUI()
