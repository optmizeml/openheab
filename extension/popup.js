/**
 * ExecuteOS Local Operator - Popup Script
 */

document.addEventListener('DOMContentLoaded', async () => {
  const statusEl = document.getElementById('status')
  const pairingForm = document.getElementById('pairing-form')
  const connectedActions = document.getElementById('connected-actions')
  const userIdInput = document.getElementById('userId')
  const sessionIdInput = document.getElementById('sessionId')
  const pairButton = document.getElementById('pair-button')
  const disconnectButton = document.getElementById('disconnect-button')
  
  // Load connection status
  const { status, userId, sessionId } = await chrome.runtime.sendMessage({ type: 'get_connection_status' })
  
  updateUI(status, userId, sessionId)
  
  // Pair button
  pairButton.addEventListener('click', async () => {
    const userId = userIdInput.value.trim()
    const sessionId = sessionIdInput.value.trim()
    
    if (!userId || !sessionId) {
      alert('Please enter User ID and Session ID')
      return
    }
    
    const result = await chrome.runtime.sendMessage({
      type: 'pair',
      userId,
      sessionId,
    })
    
    if (result.success) {
      updateUI('connecting', userId, sessionId)
    } else {
      alert('Failed to pair')
    }
  })
  
  // Disconnect button
  disconnectButton.addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'disconnect' })
    updateUI('disconnected', null, null)
  })
  
  // Update UI
  function updateUI(status, userId, sessionId) {
    statusEl.textContent = status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting...' : 'Disconnected'
    statusEl.className = `status ${status}`
    
    if (status === 'connected') {
      pairingForm.classList.add('hidden')
      connectedActions.classList.remove('hidden')
    } else {
      pairingForm.classList.remove('hidden')
      connectedActions.classList.add('hidden')
      
      if (userId) {
        userIdInput.value = userId
      }
      if (sessionId) {
        sessionIdInput.value = sessionId
      }
    }
  }
  
  // Listen for status updates
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'connection_status_update') {
      updateUI(message.status, message.userId, message.sessionId)
    }
  })
})
