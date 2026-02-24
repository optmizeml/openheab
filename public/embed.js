/**
 * OpenHeab — Embed badge loader. No PII. data-ref only. Links to /public/v/<ref>.
 */

(function () {
  const badges = document.querySelectorAll('[data-executionos-badge]')
  badges.forEach((badge) => {
    const ref = badge.getAttribute('data-ref')
    if (!ref) return
    
    const baseUrl = window.location.origin
    const verifyUrl = `${baseUrl}/api/public/clearing/${ref}`
    
    fetch(verifyUrl)
      .then((r) => r.json())
      .then((data) => {
        const status = data.drift_status === 'diverged' ? 'drift_detected' : data.canonical ? 'verified' : 'stable'
        badge.setAttribute('data-executionos-status', status)
        badge.textContent = status === 'verified' ? '✓ Verified' : status === 'stable' ? '○ Stable' : '⚠ Drift'
        
        var proofUrl = baseUrl + '/public/v/' + ref
        var link = document.createElement('a')
        link.href = status === 'verified' || status === 'stable' ? proofUrl : baseUrl + '/public/landing'
        link.textContent = (status === 'verified' || status === 'stable') ? 'Verified by OpenHeab' : 'Powered by OpenHeab'
        link.className = 'executionos-powered-link'
        link.setAttribute('title', 'This does not share your accounts.')
        link.style.cssText = 'font-size: 10px; color: #666; text-decoration: none; margin-left: 4px;'
        link.addEventListener('click', function () {
          fetch(baseUrl + '/api/metrics/embed-click', { method: 'POST', body: JSON.stringify({ executionEventId: ref }) }).catch(function () {})
        })
        badge.appendChild(link)
        
        fetch(baseUrl + '/api/metrics/embed-impression', { method: 'POST', body: JSON.stringify({ executionEventId: ref }) }).catch(function () {})
      })
      .catch(() => {
        badge.setAttribute('data-executionos-status', 'unknown')
      })
  })
})()
