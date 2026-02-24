/**
 * COLLECTIVE INTELLIGENCE ENGINE - Privacy Enforcement
 * 
 * PHASE 6: Enforce privacy guarantees
 */

/**
 * Validate data before contributing to global intelligence
 */
export function validatePrivacy(data: Record<string, any>): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  const forbiddenKeywords = [
    'merchant',
    'amount',
    'user',
    'email',
    'company',
    'organization',
    'name',
    'identifier',
    'customer',
    'client',
  ]

  // Check all string values
  function checkValue(value: any, path: string = ''): void {
    if (typeof value === 'string') {
      const lowerValue = value.toLowerCase()
      for (const keyword of forbiddenKeywords) {
        if (lowerValue.includes(keyword)) {
          errors.push(`Privacy violation at ${path}: contains "${keyword}"`)
        }
      }
    } else if (typeof value === 'object' && value !== null) {
      if (Array.isArray(value)) {
        value.forEach((item, index) => {
          checkValue(item, `${path}[${index}]`)
        })
      } else {
        for (const [key, val] of Object.entries(value)) {
          const lowerKey = key.toLowerCase()
          for (const keyword of forbiddenKeywords) {
            if (lowerKey.includes(keyword)) {
              errors.push(`Privacy violation at ${path}.${key}: key contains "${keyword}"`)
            }
          }
          checkValue(val, path ? `${path}.${key}` : key)
        }
      }
    }
  }

  checkValue(data)

  return {
    valid: errors.length === 0,
    errors,
  }
}

/**
 * Sanitize data before storing
 */
export function sanitizeForGlobalStorage(data: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {}

  for (const [key, value] of Object.entries(data)) {
    const lowerKey = key.toLowerCase()
    
    // Skip forbidden keys
    if (['merchant', 'amount', 'user', 'email', 'company', 'organization', 'name', 'identifier'].some(
      forbidden => lowerKey.includes(forbidden)
    )) {
      continue
    }

    if (typeof value === 'string') {
      // Remove PII patterns
      sanitized[key] = value
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[email]')
        .replace(/\$[\d,]+\.?\d*/g, '[amount]')
        .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[card]')
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeForGlobalStorage(value)
    } else {
      sanitized[key] = value
    }
  }

  return sanitized
}
