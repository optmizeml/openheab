/**
 * Protocol Distribution Layer — Sidecar Ambient Detection
 * Detects reference blocks on webpages (visible DOM only, no background crawling).
 */

/**
 * Scan visible DOM for ExecutionOS references.
 */
export function detectReferencesInPage() {
  const results = []
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    null
  )

  let node
  while ((node = walker.nextNode())) {
    const text = node.textContent || ''
    if (text.includes('executionos://ref/') || text.includes('[Execution Reference]')) {
      // Extract reference
      const refMatch = text.match(/executionos:\/\/ref\/([^.]+(?:\.(.+))?)/)
      const blockMatch = text.match(/\[Execution Reference[^\]]*\]/)
      
      if (refMatch || blockMatch) {
        const parent = node.parentElement
        if (parent && isVisible(parent)) {
          results.push({
            element: parent,
            reference: refMatch ? refMatch[0] : blockMatch[0],
            executionEventId: refMatch ? refMatch[1] : null,
          })
        }
      }
    }
  }

  return results
}

/**
 * Check if element is visible in viewport.
 */
function isVisible(element: HTMLElement): boolean {
  const rect = element.getBoundingClientRect()
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.top >= 0 &&
    rect.left >= 0 &&
    rect.bottom <= window.innerHeight &&
    rect.right <= window.innerWidth
  )
}

/**
 * Create indicator panel for detected reference.
 */
export function createReferenceIndicator(reference) {
  const indicator = document.createElement('div')
  indicator.id = 'executionos-reference-indicator'
  indicator.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: #1e293b;
    color: #fff;
    padding: 8px 12px;
    border-radius: 4px;
    font-size: 12px;
    cursor: pointer;
    z-index: 999999;
    box-shadow: 0 2px 8px rgba(0,0,0,0.2);
  `
  indicator.textContent = 'Verifiable operational outcome detected'
  indicator.onclick = () => {
    if (reference.executionEventId) {
      const baseUrl = chrome.runtime.getManifest().homepage_url || 'https://app.executeos.com'
      window.open(`${baseUrl}/verify/event/${reference.executionEventId}`, '_blank')
    }
  }
  return indicator
}

/**
 * Initialize reference detection (run on page load and DOM mutations).
 */
export function initReferenceDetection() {
  if (typeof document === 'undefined' || !document.body) {
    // Wait for DOM
    if (typeof window !== 'undefined') {
      window.addEventListener('DOMContentLoaded', initReferenceDetection)
    }
    return
  }

  // Initial scan
  const refs = detectReferencesInPage()
  if (refs.length > 0 && !document.getElementById('executionos-reference-indicator')) {
    const indicator = createReferenceIndicator(refs[0])
    document.body.appendChild(indicator)
  }

  // Watch for DOM mutations
  const observer = new MutationObserver(() => {
    const refs = detectReferencesInPage()
    if (refs.length > 0 && !document.getElementById('executionos-reference-indicator')) {
      const indicator = createReferenceIndicator(refs[0])
      document.body.appendChild(indicator)
    }
  })

  observer.observe(document.body, {
    childList: true,
    subtree: true,
  })

  return observer
}
