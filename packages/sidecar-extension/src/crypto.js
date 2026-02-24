/**
 * Sidecar — SHA-256 helper using WebCrypto (no Node deps).
 * Used by content script for tab context hash only.
 */
async function sha256Hex(str) {
  const enc = new TextEncoder().encode(str)
  const hash = await crypto.subtle.digest('SHA-256', enc)
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

if (typeof window !== 'undefined') {
  window.__sidecar_sha256 = sha256Hex
}
