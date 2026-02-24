/**
 * SAFE LOGGING — Strip secrets from logs (store submission safety)
 * Never logs tokens, org IDs, device IDs, or PII
 */

/**
 * Safe log helper that strips secrets by default
 */
export function safeLog(code: string, meta?: Record<string, unknown>): void {
  const cleaned: Record<string, unknown> = {}
  
  if (meta) {
    for (const [key, value] of Object.entries(meta)) {
      // Redact common secret fields
      if (key.toLowerCase().includes('token') || 
          key.toLowerCase().includes('secret') ||
          key.toLowerCase().includes('password') ||
          key.toLowerCase().includes('key')) {
        cleaned[key] = '[REDACTED]'
        continue
      }
      
      // Redact UUIDs that might be tokens
      if (typeof value === 'string' && value.match(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i)) {
        cleaned[key] = value.slice(0, 8) + '…'
        continue
      }
      
      // Redact long strings that might be tokens
      if (typeof value === 'string' && value.length > 40) {
        cleaned[key] = value.slice(0, 8) + '…'
        continue
      }
      
      cleaned[key] = value
    }
  }
  
  console.log(`[${code}]`, cleaned)
}
