/**
 * Startup Validation
 * 
 * PHASE 8: Enforce environment validation at application startup
 * Fails fast if required environment variables are missing
 */

import { validateBoot } from './boot-validator'

let startupValidated = false
let startupValidationError: Error | null = null

/**
 * Validate environment and database at startup
 * Should be called early in application lifecycle
 */
export async function validateStartup(): Promise<{ valid: boolean; error?: Error }> {
  if (startupValidated) {
    if (startupValidationError) {
      return { valid: false, error: startupValidationError }
    }
    return { valid: true }
  }

  try {
    const result = await validateBoot()
    
    if (!result.valid) {
      const error = new Error(
        `Startup validation failed:\n` +
        `Environment: ${result.env.valid ? 'OK' : 'FAILED'}\n` +
        `Database: ${result.db.valid ? 'OK' : 'FAILED'}\n` +
        `Errors: ${JSON.stringify(result.env.errors || [], null, 2)}\n` +
        `Missing: ${result.env.missing?.join(', ') || 'none'}`
      )
      
      startupValidationError = error
      startupValidated = true
      
      // In production, log error but don't throw (to allow graceful degradation)
      if (process.env.NODE_ENV === 'production') {
        console.error('[Startup Validation]', error.message)
        return { valid: false, error }
      } else {
        // In development, throw to fail fast
        throw error
      }
    }
    
    startupValidated = true
    return { valid: true }
  } catch (error) {
    startupValidationError = error instanceof Error ? error : new Error(String(error))
    startupValidated = true
    
    if (process.env.NODE_ENV === 'production') {
      console.error('[Startup Validation]', error)
      return { valid: false, error: startupValidationError }
    } else {
      throw error
    }
  }
}

/**
 * Get startup validation status
 */
export function getStartupValidationStatus(): {
  validated: boolean
  valid: boolean
  error: Error | null
} {
  return {
    validated: startupValidated,
    valid: !startupValidationError,
    error: startupValidationError,
  }
}
