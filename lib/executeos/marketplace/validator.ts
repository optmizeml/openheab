/**
 * Marketplace Pack Validator
 * 
 * PHASE 24 — MARKETPLACE SDK + VERIFIED PACKS
 * 
 * Automated checks for unsafe behaviors:
 * - Security checks
 * - Permission validation
 * - Risk assessment
 * - Abuse detection
 */

import { PackManifest, PackAction, PackPermissions } from './sdk'

export interface ValidationResult {
  valid: boolean
  errors: ValidationError[]
  warnings: ValidationWarning[]
  riskScore: number // 0-100
}

export interface ValidationError {
  code: string
  message: string
  severity: 'error' | 'warning'
  field?: string
}

export interface ValidationWarning {
  code: string
  message: string
  field?: string
}

/**
 * Validate pack for safety
 */
export async function validatePackSafety(manifest: PackManifest): Promise<ValidationResult> {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  let riskScore = 0

  // Check for unsafe permissions
  const permissionChecks = checkUnsafePermissions(manifest.permissions)
  errors.push(...permissionChecks.errors)
  warnings.push(...permissionChecks.warnings)
  riskScore += permissionChecks.riskScore

  // Check for unsafe actions
  const actionChecks = checkUnsafeActions(manifest.capabilities)
  errors.push(...actionChecks.errors)
  warnings.push(...actionChecks.warnings)
  riskScore += actionChecks.riskScore

  // Check for malicious patterns
  const patternChecks = checkMaliciousPatterns(manifest)
  errors.push(...patternChecks.errors)
  warnings.push(...patternChecks.warnings)
  riskScore += patternChecks.riskScore

  // Check for excessive permissions
  const excessiveChecks = checkExcessivePermissions(manifest.permissions)
  warnings.push(...excessiveChecks.warnings)
  riskScore += excessiveChecks.riskScore

  // Check for missing required fields
  const requiredChecks = checkRequiredFields(manifest)
  errors.push(...requiredChecks.errors)

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    riskScore: Math.min(100, riskScore),
  }
}

/**
 * Check for unsafe permissions
 */
function checkUnsafePermissions(permissions: PackPermissions[]): {
  errors: ValidationError[]
  warnings: ValidationWarning[]
  riskScore: number
} {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  let riskScore = 0

  const permissionScopes = permissions.map(p => p.scope)
  
  // Network access without restrictions
  if (permissionScopes.includes('network') && !permissionScopes.includes('network.read')) {
    warnings.push({
      code: 'UNRESTRICTED_NETWORK',
      message: 'Network access is unrestricted. Consider limiting to specific domains.',
      field: 'permissions.network',
    })
    riskScore += 20
  }

  // Storage access
  if (permissionScopes.includes('storage')) {
    warnings.push({
      code: 'STORAGE_ACCESS',
      message: 'Pack requests storage access. Ensure this is necessary.',
      field: 'permissions.storage',
    })
    riskScore += 15
  }

  // Browser automation
  if (permissionScopes.includes('browser')) {
    warnings.push({
      code: 'BROWSER_ACCESS',
      message: 'Pack requests browser automation. This is high-risk.',
      field: 'permissions.browser',
    })
    riskScore += 25
  }

  // Sandbox execution
  if (permissionScopes.includes('sandbox')) {
    warnings.push({
      code: 'SANDBOX_ACCESS',
      message: 'Pack requests code execution. This is very high-risk.',
      field: 'permissions.sandbox',
    })
    riskScore += 30
  }

  // Write permissions without restrictions
  const writePermissions = permissionScopes.filter(s => s.includes('.write'))
  if (writePermissions.length > 10) {
    warnings.push({
      code: 'EXCESSIVE_WRITE_PERMISSIONS',
      message: 'Pack requests many write permissions. Consider scoping down.',
      field: 'permissions.write',
    })
    riskScore += 10
  }

  return { errors, warnings, riskScore }
}

/**
 * Check for unsafe actions
 */
function checkUnsafeActions(actions: PackAction[]): {
  errors: ValidationError[]
  warnings: ValidationWarning[]
  riskScore: number
} {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  let riskScore = 0

  // High-risk actions without approval requirement
  const highRiskActions = actions.filter(a => a.riskLevel === 'high' && !a.requiresApproval)
  if (highRiskActions.length > 0) {
    errors.push({
      code: 'HIGH_RISK_WITHOUT_APPROVAL',
      message: `High-risk actions must require approval: ${highRiskActions.map(a => a.name).join(', ')}`,
      severity: 'error',
    })
    riskScore += 30
  }

  // Actions with dangerous names
  const dangerousNames = ['delete', 'remove', 'destroy', 'clear', 'reset', 'format']
  actions.forEach(action => {
    const nameLower = action.name.toLowerCase()
    if (dangerousNames.some(danger => nameLower.includes(danger))) {
      if (action.riskLevel !== 'high' || !action.requiresApproval) {
        warnings.push({
          code: 'DANGEROUS_ACTION_NAME',
          message: `Action "${action.name}" has a dangerous name but is not marked high-risk or requiring approval`,
          field: `actions.${action.id}`,
        })
        riskScore += 15
      }
    }
  })

  // Actions without input validation
  actions.forEach(action => {
    if (!action.inputSchema || Object.keys(action.inputSchema).length === 0) {
      warnings.push({
        code: 'NO_INPUT_VALIDATION',
        message: `Action "${action.name}" has no input schema validation`,
        field: `actions.${action.id}.inputSchema`,
      })
      riskScore += 5
    }
  })

  // Too many actions
  if (actions.length > 50) {
    warnings.push({
      code: 'TOO_MANY_ACTIONS',
      message: 'Pack has more than 50 actions. Consider splitting into multiple packs.',
      field: 'actions',
    })
    riskScore += 5
  }

  return { errors, warnings, riskScore }
}

/**
 * Check for malicious patterns
 */
function checkMaliciousPatterns(manifest: PackManifest): {
  errors: ValidationError[]
  warnings: ValidationWarning[]
  riskScore: number
} {
  const errors: ValidationError[] = []
  const warnings: ValidationWarning[] = []
  let riskScore = 0

  // Check for suspicious patterns in description/name
  const suspiciousPatterns = ['eval', 'exec', 'script', 'code', 'function', 'hack', 'bypass']
  const combinedText = `${manifest.name} ${manifest.description}`.toLowerCase()
  
  for (const pattern of suspiciousPatterns) {
    if (combinedText.includes(pattern)) {
      warnings.push({
        code: 'SUSPICIOUS_PATTERN',
        message: `Pack contains suspicious pattern: "${pattern}"`,
        field: 'description',
      })
      riskScore += 10
    }
  }
  
  // Check for suspicious metadata (if it exists in the future)
  const manifestAny = manifest as any
  if (manifestAny.metadata) {
    const suspiciousKeys = ['eval', 'exec', 'script', 'code', 'function']
    for (const key of Object.keys(manifestAny.metadata)) {
      if (suspiciousKeys.some(s => key.toLowerCase().includes(s))) {
        errors.push({
          code: 'SUSPICIOUS_METADATA',
          message: `Metadata contains suspicious key: ${key}`,
          severity: 'error',
          field: `metadata.${key}`,
        })
        riskScore += 40
      }
    }
  }

  // Check for obfuscated code in description
  if (manifest.description && (manifest.description.includes('eval(') || manifest.description.includes('Function('))) {
    errors.push({
      code: 'OBFUSCATED_CODE',
      message: 'Description contains suspicious code patterns',
      severity: 'error',
      field: 'description',
    })
    riskScore += 50
  }

  // Check for external script references
  if ((manifest as any).metadata?.scripts) {
    warnings.push({
      code: 'EXTERNAL_SCRIPTS',
      message: 'Pack references external scripts. Ensure they are from trusted sources.',
      field: 'metadata.scripts',
    })
    riskScore += 20
  }

  return { errors, warnings, riskScore }
}

/**
 * Check for excessive permissions
 */
function checkExcessivePermissions(permissions: PackPermissions[]): {
  warnings: ValidationWarning[]
  riskScore: number
} {
  const warnings: ValidationWarning[] = []
  let riskScore = 0

  const permissionScopes = permissions.map(p => p.scope)
  
  // All permissions enabled
  const allEnabled =
    permissionScopes.includes('network') &&
    permissionScopes.includes('storage') &&
    permissionScopes.includes('browser') &&
    permissionScopes.includes('sandbox')

  if (allEnabled) {
    warnings.push({
      code: 'ALL_PERMISSIONS_ENABLED',
      message: 'Pack requests all permissions. This is highly suspicious.',
      field: 'permissions',
    })
    riskScore += 40
  }

  // Read permissions on everything
  if (permissionScopes.includes('*') || permissionScopes.includes('read.*')) {
    warnings.push({
      code: 'UNRESTRICTED_READ',
      message: 'Pack requests unrestricted read access. Consider scoping down.',
      field: 'permissions.read',
    })
    riskScore += 15
  }

  // Write permissions on everything
  if (permissionScopes.includes('write.*')) {
    warnings.push({
      code: 'UNRESTRICTED_WRITE',
      message: 'Pack requests unrestricted write access. This is dangerous.',
      field: 'permissions.write',
    })
    riskScore += 25
  }

  return { warnings, riskScore }
}

/**
 * Check required fields
 */
function checkRequiredFields(manifest: PackManifest): {
  errors: ValidationError[]
} {
  const errors: ValidationError[] = []

  if (!manifest.name || manifest.name.trim().length === 0) {
    errors.push({
      code: 'MISSING_NAME',
      message: 'Pack name is required',
      severity: 'error',
      field: 'name',
    })
  }

  if (!manifest.description || manifest.description.trim().length === 0) {
    errors.push({
      code: 'MISSING_DESCRIPTION',
      message: 'Pack description is required',
      severity: 'error',
      field: 'description',
    })
  }

  if (!manifest.author || !manifest.author.name || manifest.author.name.trim().length === 0) {
    errors.push({
      code: 'MISSING_AUTHOR',
      message: 'Pack author is required',
      severity: 'error',
      field: 'author',
    })
  }

  if (!manifest.capabilities || manifest.capabilities.length === 0) {
    errors.push({
      code: 'NO_ACTIONS',
      message: 'Pack must have at least one capability',
      severity: 'error',
      field: 'capabilities',
    })
  }

  return { errors }
}

/**
 * Check if pack is safe to publish
 */
export function isPackSafeToPublish(validationResult: ValidationResult): boolean {
  // Must have no errors
  if (validationResult.errors.length > 0) {
    return false
  }

  // Risk score must be below threshold
  if (validationResult.riskScore > 70) {
    return false
  }

  return true
}

/**
 * Get safety recommendations
 */
export function getSafetyRecommendations(validationResult: ValidationResult): string[] {
  const recommendations: string[] = []

  if (validationResult.riskScore > 50) {
    recommendations.push('Consider reducing permissions to only what is necessary')
  }

  if (validationResult.warnings.some(w => w.code === 'HIGH_RISK_WITHOUT_APPROVAL')) {
    recommendations.push('Mark high-risk actions as requiring approval')
  }

  if (validationResult.warnings.some(w => w.code === 'UNRESTRICTED_NETWORK')) {
    recommendations.push('Limit network access to specific domains')
  }

  if (validationResult.warnings.some(w => w.code === 'ALL_PERMISSIONS_ENABLED')) {
    recommendations.push('Request only the permissions you actually need')
  }

  return recommendations
}
