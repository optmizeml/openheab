/**
 * ExecutionOS Sidecar — Background (MV3 service worker)
 * Device token; SSE stream (credentials: omit); persist last state + sseConnectedAt; tab bindings; panel messaging.
 * On 401: set unauthorized, stop SSE.
 */

const DEFAULT_BASE = 'http://localhost:3000'
const MAX_BACKOFF_MS = 30000
const INITIAL_BACKOFF_MS = 2000
const STORAGE_KEYS = [
  'deviceToken',
  'baseUrl',
  'orgId',
  'deviceId',
  'sidecar_device_id',
  'sidecarLastState',
  'sseConnectedAt',
  'sseUnauthorized',
  'tabBindings',
]

function getTabBindingsKey(tabId) {
  return 'sidecar_tab_' + tabId
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(['baseUrl'], (r) => {
    if (!r.baseUrl) chrome.storage.local.set({ baseUrl: DEFAULT_BASE })
  })
})

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'GET_TOKEN') {
    chrome.storage.local.get(['deviceToken', 'baseUrl', 'orgId', 'deviceId', 'sseConnectedAt', 'sseUnauthorized'], (r) => {
      sendResponse({
        token: r.deviceToken,
        baseUrl: r.baseUrl || DEFAULT_BASE,
        orgId: r.orgId,
        deviceId: r.deviceId,
        sseConnectedAt: r.sseConnectedAt,
        sseUnauthorized: r.sseUnauthorized,
      })
    })
    return true
  }
  if (msg.type === 'SET_TOKEN') {
    chrome.storage.local.set(
      {
        deviceToken: msg.token,
        baseUrl: msg.baseUrl || DEFAULT_BASE,
        orgId: msg.orgId ?? null,
        deviceId: msg.deviceId ?? null,
        sseUnauthorized: false,
      },
      () => sendResponse({ ok: true })
    )
    return true
  }
  if (msg.type === 'CLEAR_TOKEN') {
    chrome.storage.local.remove(['deviceToken', 'orgId', 'deviceId', 'sseUnauthorized'], () => sendResponse({ ok: true }))
    return true
  }
  if (msg.type === 'REQUEST_TAB_CONTEXT') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) {
        sendResponse({ tab_context_hash: null, landmark_count: 0 })
        return
      }
      chrome.tabs.sendMessage(
        tabs[0].id,
        { type: 'SIDECAR_GET_TAB_CONTEXT' },
        (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ tab_context_hash: null, landmark_count: 0 })
            return
          }
          sendResponse(response || { tab_context_hash: null, landmark_count: 0 })
        }
      )
    })
    return true
  }
  if (msg.type === 'REQUEST_SUBJECT_CANDIDATES') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) {
        sendResponse({ candidates: [] })
        return
      }
      chrome.tabs.sendMessage(
        tabs[0].id,
        { type: 'REQUEST_SUBJECT_CANDIDATES' },
        (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ candidates: [] })
            return
          }
          sendResponse(response || { candidates: [] })
        }
      )
    })
    return true
  }
  if (msg.type === 'BIND_TO_TAB') {
    const { subjectType, subjectFingerprint } = msg
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) {
        sendResponse({ ok: false, error: 'No active tab' })
        return
      }
      const tabId = tabs[0].id
      chrome.tabs.sendMessage(
        tabId,
        { type: 'SIDECAR_GET_TAB_CONTEXT' },
        (ctx) => {
          if (chrome.runtime.lastError || !ctx) {
            sendResponse({ ok: false, error: 'Could not get tab context' })
            return
          }
          const binding = {
            subjectType,
            subjectFingerprint,
            tab_context_hash: ctx.tab_context_hash,
            tabId,
          }
          chrome.storage.local.set({ [getTabBindingsKey(tabId)]: binding }, () => {
            chrome.storage.local.set({ sidecarActiveTabId: tabId }, () => sendResponse({ ok: true, binding }))
          })
        }
      )
    })
    return true
  }
  if (msg.type === 'GET_ACTIVE_BINDING') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) {
        sendResponse(null)
        return
      }
      chrome.storage.local.get([getTabBindingsKey(tabs[0].id)], (r) => {
        sendResponse(r[getTabBindingsKey(tabs[0].id)] || null)
      })
    })
    return true
  }
  if (msg.type === 'RUN_PLAN') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) {
        sendResponse({ error: 'No active tab', manualLoginRequired: false })
        return
      }
      chrome.tabs.sendMessage(
        tabs[0].id,
        { type: 'RUN_PLAN', plan: msg.plan, nonDestructiveOnly: msg.nonDestructiveOnly },
        (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ error: chrome.runtime.lastError.message, manualLoginRequired: false })
            return
          }
          sendResponse(response || { error: 'No response' })
        }
      )
    })
    return true
  }
  if (msg.type === 'RUN_BROWSER_TASK') {
    const { taskId, target_system, action_family, step_limit } = msg
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]?.id) {
        sendResponse({ status: 'BROWSER_TASK_NEEDS_USER', error: 'No active tab' })
        return true
      }
      chrome.tabs.sendMessage(
        tabs[0].id,
        { type: 'RUN_BROWSER_TASK', taskId, target_system, action_family, step_limit },
        (response) => {
          if (chrome.runtime.lastError) {
            sendResponse({ status: 'BROWSER_TASK_NEEDS_USER', error: chrome.runtime.lastError.message })
            return
          }
          sendResponse(response || { status: 'BROWSER_TASK_DONE', completed: false })
        }
      )
    })
    return true
  }
})

async function streamState(token, baseUrl, callback) {
  const url = `${baseUrl.replace(/\/$/, '')}/api/sidecar/stream`
  // Load version (fallback to default)
  let extVersion = '1.0.0'
  try {
    const versionUrl = chrome.runtime.getURL('src/version.js')
    const versionRes = await fetch(versionUrl)
    if (versionRes.ok) {
      const versionText = await versionRes.text()
      const match = versionText.match(/EXT_VERSION\s*=\s*['"]([^'"]+)['"]/)
      if (match) extVersion = match[1]
    }
  } catch {
    // Use default
  }
  
  try {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-ExecutionOS-Ext-Version': extVersion,
        'X-ExecutionOS-Ext-Proto': '1',
      },
      credentials: 'omit',
      signal: AbortSignal.timeout(60000),
    })
    if (!res.ok) {
      if (res.status === 401) callback({ type: 'auth_error' })
      else callback({ type: 'error', error: res.statusText })
      return
    }
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    const connectedAt = new Date().toISOString()
    chrome.storage.local.set({ sseConnectedAt: connectedAt, sseUnauthorized: false })
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      const lines = buf.split('\n')
      buf = lines.pop() || ''
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6))
            callback({ type: 'state', state: data })
          } catch (_) {}
        }
      }
    }
    callback({ type: 'end' })
  } catch (e) {
    if (e.name === 'AbortError') callback({ type: 'end' })
    else callback({ type: 'error', error: e.message })
  }
}

async function streamLoop() {
  const { deviceToken, baseUrl } = await new Promise((r) => chrome.storage.local.get(['deviceToken', 'baseUrl'], r))
  if (!deviceToken) return
  let backoff = INITIAL_BACKOFF_MS
  const run = () => {
    streamState(deviceToken, baseUrl || DEFAULT_BASE, (event) => {
      if (event.type === 'auth_error') {
        chrome.storage.local.set({ sseUnauthorized: true })
        chrome.storage.local.remove(['deviceToken'])
        chrome.runtime.sendMessage({ type: 'PANEL_STATE_UPDATE', payload: { unauthorized: true } }).catch(() => {})
        return
      }
      if (event.type === 'state' && event.state) {
        chrome.storage.local.set({
          sidecarLastState: event.state,
          sseConnectedAt: new Date().toISOString(),
        })
        chrome.runtime.sendMessage({ type: 'PANEL_STATE_UPDATE', payload: event.state }).catch(() => {})
      }
      if (event.type === 'end' || event.type === 'error') {
        setTimeout(run, Math.min(backoff, MAX_BACKOFF_MS))
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS)
      }
    })
  }
  run()
}

chrome.storage.local.get(['deviceToken'], (r) => {
  if (r.deviceToken) streamLoop()
})

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.deviceToken) {
    if (changes.deviceToken.newValue) streamLoop()
  }
})

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'RETRY_STREAM') streamLoop()
})

chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.storage.local.set({ sidecarActiveTabId: activeInfo.tabId })
})

// Cross-browser compatibility: openPanel abstraction
function openPanel() {
  if (chrome.sidePanel) {
    // Chrome/Edge: use side panel
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
    const windowId = (typeof chrome !== 'undefined' && chrome.windows && chrome.windows.WINDOW_ID_CURRENT !== undefined)
      ? chrome.windows.WINDOW_ID_CURRENT
      : -2
    chrome.sidePanel.open({ windowId }).catch(() => {
      // Fallback: open as tab
      chrome.tabs.create({ url: chrome.runtime.getURL('src/panel.html') })
    })
  } else {
    // Firefox fallback: open as tab or popup
    chrome.tabs.create({ url: chrome.runtime.getURL('src/panel.html') })
  }
}

if (chrome.sidePanel) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {})
}

// Export for use in panel
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { openPanel }
}
