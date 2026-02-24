/**
 * ExecuteOS Local Operator - Background Service Worker
 * 
 * Handles:
 * - Extension-server communication (WebSocket/SSE)
 * - Action queue management
 * - Proof generation coordination
 * - Connection state management
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3000'

let wsConnection = null
let connectionState = 'disconnected' // disconnected, connecting, connected, error
let userId = null
let sessionId = null
let actionQueue = []
let currentAction = null

// Initialize on install
chrome.runtime.onInstalled.addListener(() => {
  console.log('ExecuteOS Local Operator installed')
  initializeConnection()
})

// Initialize connection
async function initializeConnection() {
  try {
    // Get stored credentials
    const { userId: storedUserId, sessionId: storedSessionId } = await chrome.storage.local.get(['userId', 'sessionId'])
    
    if (storedUserId && storedSessionId) {
      userId = storedUserId
      sessionId = storedSessionId
      await connectWebSocket()
    } else {
      // Show popup to pair
      await chrome.action.setBadgeText({ text: '!' })
      await chrome.action.setBadgeBackgroundColor({ color: '#ff0000' })
    }
  } catch (error) {
    console.error('Failed to initialize connection:', error)
    connectionState = 'error'
  }
}

// Connect WebSocket
async function connectWebSocket() {
  if (connectionState === 'connected' || connectionState === 'connecting') {
    return
  }

  connectionState = 'connecting'
  
  try {
    const ws = new WebSocket(`${WS_URL}/api/extension/ws?userId=${userId}&sessionId=${sessionId}`)
    
    ws.onopen = () => {
      console.log('WebSocket connected')
      connectionState = 'connected'
      chrome.action.setBadgeText({ text: '' })
      sendConnectionStatus('connected')
      
      // PHASE 3: Start heartbeat
      startHeartbeat()
    }
    
    ws.onmessage = async (event) => {
      try {
        const message = JSON.parse(event.data)
        await handleServerMessage(message)
      } catch (error) {
        console.error('Failed to handle server message:', error)
      }
    }
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error)
      connectionState = 'error'
      sendConnectionStatus('error')
    }
    
    ws.onclose = () => {
      console.log('[ExecuteOS] WebSocket closed')
      connectionState = 'disconnected'
      sendConnectionStatus('disconnected')
      stopHeartbeat() // PHASE 3: Stop heartbeat on disconnect
      
      // PHASE 2: Exponential backoff reconnection
      let reconnectDelay = 1000
      const maxDelay = 60000
      
      const attemptReconnect = () => {
        if (userId && sessionId) {
          console.log(`[ExecuteOS] Attempting to reconnect in ${reconnectDelay}ms...`)
          setTimeout(() => {
            connectWebSocket().catch(() => {
              // Double delay for next attempt (with max cap)
              reconnectDelay = Math.min(reconnectDelay * 2, maxDelay)
              attemptReconnect()
            })
          }, reconnectDelay)
        }
      }
      
      attemptReconnect()
    }
    
    wsConnection = ws
  } catch (error) {
    console.error('Failed to connect WebSocket:', error)
    connectionState = 'error'
    sendConnectionStatus('error')
  }
}

// Handle server messages
async function handleServerMessage(message) {
  switch (message.type) {
    case 'action':
      await handleActionRequest(message.action)
      break
    case 'cancel':
      await cancelCurrentAction()
      break
    case 'pause':
      await pauseCurrentAction()
      break
    case 'resume':
      await resumeCurrentAction()
      break
    case 'ping':
      sendMessage({ type: 'pong' })
      break
    default:
      console.warn('Unknown message type:', message.type)
  }
}

// PHASE 2: Enhanced action request handling with idempotency and replay
async function handleActionRequest(action) {
  console.log('[ExecuteOS] Received action request:', action)
  
  // Check if action already done (idempotency)
  const actionKey = `${action.stepId}-${action.idempotencyKey}`
  const { executedActions, stepReplays } = await chrome.storage.local.get(['executedActions', 'stepReplays'])
  const executed = executedActions || []
  const replays = stepReplays || {}
  
  if (executed.includes(actionKey)) {
    // PHASE 2: Return replay data if available
    const replay = replays[actionKey]
    sendMessage({
      type: 'action_result',
      stepId: action.stepId,
      success: true,
      skipped: true,
      message: 'Action already executed',
      proof: replay?.proof || {
        actionId: action.stepId,
        timestamp: new Date().toISOString(),
        idempotencyKey: action.idempotencyKey,
        alreadyDone: true,
      },
      replay: replay,
    })
    return
  }
  
  // Add to queue
  actionQueue.push(action)
  
  // Process queue
  await processActionQueue()
}

// Process action queue
async function processActionQueue() {
  if (currentAction || actionQueue.length === 0) {
    return
  }
  
  const action = actionQueue.shift()
  currentAction = action
  
  try {
    // Get active tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    
    if (!tab) {
      throw new Error('No active tab')
    }
    
    // Send action to content script
    const result = await chrome.tabs.sendMessage(tab.id, {
      type: 'execute_action',
      action: action,
    })
    
    // PHASE 2: Mark as executed and store replay
    const { executedActions, stepReplays } = await chrome.storage.local.get(['executedActions', 'stepReplays'])
    const executed = executedActions || []
    const replays = stepReplays || {}
    
    const actionKey = `${action.stepId}-${action.idempotencyKey}`
    executed.push(actionKey)
    
    // Store replay data
    replays[actionKey] = {
      stepId: action.stepId,
      idempotencyKey: action.idempotencyKey,
      action: action,
      proof: result.proof,
      timestamp: new Date().toISOString(),
      alreadyDone: false,
    }
    
    await chrome.storage.local.set({ 
      executedActions: executed,
      stepReplays: replays,
    })
    
    // Send result to server
    sendMessage({
      type: 'action_result',
      stepId: action.stepId,
      success: result.success,
      result: result.result,
      error: result.error,
      proof: result.proof,
      requiresAssist: result.requiresAssist,
      assistMessage: result.assistMessage,
    })
    
    currentAction = null
    
    // Process next action
    await processActionQueue()
  } catch (error) {
    console.error('Failed to execute action:', error)
    
    sendMessage({
      type: 'action_result',
      stepId: action.stepId,
      success: false,
      error: error.message,
    })
    
    currentAction = null
    await processActionQueue()
  }
}

// Cancel current action
async function cancelCurrentAction() {
  if (currentAction) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab) {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'cancel_action',
        stepId: currentAction.stepId,
      })
    }
    currentAction = null
  }
  actionQueue = []
}

// Pause current action
async function pauseCurrentAction() {
  if (currentAction) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab) {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'pause_action',
        stepId: currentAction.stepId,
      })
    }
  }
}

// Resume current action
async function resumeCurrentAction() {
  if (currentAction) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab) {
      await chrome.tabs.sendMessage(tab.id, {
        type: 'resume_action',
        stepId: currentAction.stepId,
      })
    }
  }
}

// Send message to server
function sendMessage(message) {
  if (wsConnection && wsConnection.readyState === WebSocket.OPEN) {
    wsConnection.send(JSON.stringify({
      ...message,
      userId,
      sessionId,
      timestamp: new Date().toISOString(),
    }))
  } else {
    console.warn('WebSocket not connected, message queued:', message)
    // Could queue messages here for retry
  }
}

// Send connection status to content script
function sendConnectionStatus(status) {
  chrome.tabs.query({}, (tabs) => {
    tabs.forEach((tab) => {
      chrome.tabs.sendMessage(tab.id, {
        type: 'connection_status',
        status,
      }).catch(() => {
        // Ignore errors (tab might not have content script)
      })
    })
  })
}

// Handle pairing request from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'pair') {
    userId = message.userId
    sessionId = message.sessionId
    
    chrome.storage.local.set({ userId, sessionId }, () => {
      connectWebSocket()
      sendResponse({ success: true })
    })
    
    return true
  }
  
  if (message.type === 'get_connection_status') {
    sendResponse({ status: connectionState, userId, sessionId })
    return true
  }
  
  if (message.type === 'disconnect') {
    if (wsConnection) {
      wsConnection.close()
    }
    userId = null
    sessionId = null
    chrome.storage.local.remove(['userId', 'sessionId'])
    connectionState = 'disconnected'
    sendResponse({ success: true })
    return true
  }
})

// Listen for tab updates to inject content script if needed
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    // Content script will be injected automatically via manifest
  }
})
