/**
 * ExecuteOS Local Operator - Injected Script
 * 
 * Runs in page's JavaScript context, can access page's variables and functions
 * Executes actual browser actions
 */

(function() {
  'use strict'
  
  // Prevent multiple injections
  if (window.executeosInjected) {
    return
  }
  window.executeosInjected = true
  
  console.log('ExecuteOS Local Operator injected')
  
  // Listen for messages from content script
  window.addEventListener('message', async (event) => {
    if (event.data.source !== 'executeos-content') {
      return
    }
    
    switch (event.data.type) {
      case 'execute_action':
        await handleAction(event.data.action)
        break
      case 'take_screenshot':
        handleScreenshot()
        break
      case 'cancel_action':
        cancelCurrentAction()
        break
    }
  })
  
  let currentAction = null
  
  // Handle action execution
  async function handleAction(action) {
    console.log('Injected script executing action:', action)
    
    currentAction = action
    
    try {
      let result
        
      switch (action.type) {
        case 'click':
          result = await executeClick(action)
          break
        case 'type':
          result = await executeType(action)
          break
        case 'select':
          result = await executeSelect(action)
          break
        case 'upload':
          result = await executeUpload(action)
          break
        case 'download':
          result = await executeDownload(action)
          break
        case 'extract':
          result = await executeExtract(action)
          break
        case 'navigate':
          result = await executeNavigate(action)
          break
        case 'screenshot':
          result = await executeScreenshot(action)
          break
        case 'dom_snapshot':
          result = await executeDOMSnapshot(action)
          break
        default:
          throw new Error(`Unknown action type: ${action.type}`)
      }
      
      // Send result back
      window.postMessage({
        type: 'action_result',
        stepId: action.stepId,
        result: result,
        source: 'executeos-injected',
      }, '*')
      
    } catch (error) {
      console.error('Action execution failed:', error)
      
      window.postMessage({
        type: 'action_result',
        stepId: action.stepId,
        result: {
          success: false,
          error: error.message,
        },
        source: 'executeos-injected',
      }, '*')
    } finally {
      currentAction = null
    }
  }
  
  // Execute click
  async function executeClick(action) {
    const element = await findElement(action.selector)
    
    if (!element) {
      throw new Error(`Element not found: ${action.selector}`)
    }
    
    // Scroll into view
    element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    await wait(500)
    
    // Click
    element.click()
    
    // Wait for navigation/change
    await wait(action.waitAfter || 1000)
    
    return {
      success: true,
      url: window.location.href,
      title: document.title,
    }
  }
  
  // Execute type
  async function executeType(action) {
    const element = await findElement(action.selector)
    
    if (!element) {
      throw new Error(`Element not found: ${action.selector}`)
    }
    
    // Focus
    element.focus()
    await wait(100)
    
    // Clear if needed
    if (action.clear !== false) {
      element.value = ''
      element.dispatchEvent(new Event('input', { bubbles: true }))
    }
    
    // Type
    element.value = action.value
    element.dispatchEvent(new Event('input', { bubbles: true }))
    element.dispatchEvent(new Event('change', { bubbles: true }))
    
    return {
      success: true,
      value: action.value,
    }
  }
  
  // Execute select
  async function executeSelect(action) {
    const element = await findElement(action.selector)
    
    if (!element) {
      throw new Error(`Element not found: ${action.selector}`)
    }
    
    if (element.tagName !== 'SELECT') {
      throw new Error('Element is not a select element')
    }
    
    element.value = action.value
    element.dispatchEvent(new Event('change', { bubbles: true }))
    
    return {
      success: true,
      value: action.value,
    }
  }
  
  // Execute upload
  async function executeUpload(action) {
    const element = await findElement(action.selector)
    
    if (!element) {
      throw new Error(`Element not found: ${action.selector}`)
    }
    
    if (element.tagName !== 'INPUT' || element.type !== 'file') {
      throw new Error('Element is not a file input')
    }
    
    // Note: File uploads require user interaction in browser security model
    // This would need to be handled via a file picker dialog or drag-drop
    // For now, we'll trigger the file input click and let user select
    
    element.click()
    
    return {
      success: true,
      requiresUserAction: true,
      message: 'Please select the file to upload',
    }
  }
  
  // Execute download
  async function executeDownload(action) {
    // Trigger download via link or fetch
    if (action.url) {
      const link = document.createElement('a')
      link.href = action.url
      link.download = action.filename || ''
      link.click()
      
      return {
        success: true,
        url: action.url,
      }
    } else {
      throw new Error('Download URL required')
    }
  }
  
  // Execute extract
  async function executeExtract(action) {
    const data = {}
    
    for (const [key, selector] of Object.entries(action.selectors)) {
      const element = await findElement(selector)
      if (element) {
        data[key] = element.textContent || element.value || element.innerText
      } else {
        data[key] = null
      }
    }
    
    return {
      success: true,
      data,
    }
  }
  
  // Execute navigate
  async function executeNavigate(action) {
    window.location.href = action.url
    
    // Wait for navigation
    await wait(2000)
    
    return {
      success: true,
      url: window.location.href,
      title: document.title,
    }
  }
  
  // Execute screenshot
  async function executeScreenshot(action) {
    // Screenshot is handled by content script via chrome.tabs.captureVisibleTab
    // This is just a placeholder
    return {
      success: true,
      message: 'Screenshot taken',
    }
  }
  
  // Execute DOM snapshot
  async function executeDOMSnapshot(action) {
    return {
      success: true,
      snapshot: document.documentElement.outerHTML,
      hash: hashString(document.documentElement.outerHTML),
    }
  }
  
  // Handle screenshot request
  async function handleScreenshot() {
    // Screenshot is handled by content script
    // This is just a placeholder response
    window.postMessage({
      type: 'screenshot_result',
      screenshot: null, // Would be set by content script
      source: 'executeos-injected',
    }, '*')
  }
  
  // Cancel current action
  function cancelCurrentAction() {
    currentAction = null
  }
  
  // PHASE 2: Robust selector strategy (role/text/css + fallback)
  async function findElement(selectorOrStrategies) {
    // Support both single selector (backward compat) and robust selector strategies
    let strategies = []
    
    if (typeof selectorOrStrategies === 'string') {
      // Single selector - convert to strategies
      strategies = [
        { type: 'css', value: selectorOrStrategies, priority: 1 },
        { type: 'text', value: selectorOrStrategies, priority: 2 },
      ]
    } else if (selectorOrStrategies && selectorOrStrategies.strategies) {
      // Robust selector object
      strategies = selectorOrStrategies.strategies
    } else {
      return null
    }
    
    // Try each strategy in priority order
    for (const strategy of strategies.sort((a, b) => a.priority - b.priority)) {
      let element = null
      
      try {
        switch (strategy.type) {
          case 'data-testid':
            element = document.querySelector(`[data-testid="${strategy.value}"]`)
            break
          case 'aria-label':
            element = document.querySelector(`[aria-label="${strategy.value}"]`)
            break
          case 'role':
            // Find by ARIA role
            element = document.querySelector(`[role="${strategy.value}"]`)
            if (!element) {
              // Fallback: try semantic HTML elements
              const roleToTag = {
                button: 'button',
                link: 'a',
                textbox: 'input,textarea',
                combobox: 'select',
                checkbox: 'input[type="checkbox"]',
                radio: 'input[type="radio"]',
              }
              const tag = roleToTag[strategy.value]
              if (tag) {
                element = document.querySelector(tag)
              }
            }
            break
          case 'text':
            // Find by text content (exact match first, then contains)
            const allElements = Array.from(document.querySelectorAll('*'))
            element = allElements.find(el => {
              const text = el.textContent?.trim()
              return text === strategy.value || text?.includes(strategy.value)
            })
            break
          case 'css':
            element = document.querySelector(strategy.value)
            break
          case 'xpath':
            try {
              const xpathResult = document.evaluate(
                strategy.value,
                document,
                null,
                XPathResult.FIRST_ORDERED_NODE_TYPE,
                null
              )
              element = xpathResult.singleNodeValue
            } catch (e) {
              // Invalid XPath, continue
            }
            break
        }
        
        // Check if element is visible
        if (element && isElementVisible(element)) {
          return element
        }
      } catch (error) {
        // Try next strategy
        continue
      }
    }
    
    // Wait and retry once (for dynamic content)
    await wait(500)
    return findElement(selectorOrStrategies)
  }
  
  // Check if element is visible
  function isElementVisible(element) {
    if (!element) return false
    
    const style = window.getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false
    }
    
    if (element.offsetParent === null && element.tagName !== 'BODY') {
      return false
    }
    
    return true
  }
  
  // Wait utility
  function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
  
  // Hash string
  function hashString(str) {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash
    }
    return hash.toString(36)
  }
  
})()
