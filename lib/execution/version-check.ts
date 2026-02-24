/**
 * Deployment Safety Guardrails — Version Checking
 * 
 * Ensures clients meet minimum version requirements.
 */

export interface VersionCheckResult {
  allowed: boolean
  decision?: 'upgrade_required'
  minExtensionVersion?: string
  minRuntimeVersion?: string
}

/**
 * Check if extension version meets minimum requirement.
 */
export function checkExtensionVersion(
  clientVersion: string | null,
  minVersion: string
): VersionCheckResult {
  if (!clientVersion) {
    // No version header → assume old client → require upgrade
    return {
      allowed: false,
      decision: 'upgrade_required',
      minExtensionVersion: minVersion,
    }
  }

  const [major, minor, patch] = clientVersion.split('.').map(Number)
  const [minMajor, minMinor, minPatch] = minVersion.split('.').map(Number)

  if (
    major < minMajor ||
    (major === minMajor && minor < minMinor) ||
    (major === minMajor && minor === minMinor && patch < minPatch)
  ) {
    return {
      allowed: false,
      decision: 'upgrade_required',
      minExtensionVersion: minVersion,
    }
  }

  return { allowed: true }
}

/**
 * Check if runtime version meets minimum requirement.
 */
export function checkRuntimeVersion(
  clientVersion: string | null,
  minVersion: string
): VersionCheckResult {
  if (!clientVersion) {
    // No version header → assume old client → require upgrade
    return {
      allowed: false,
      decision: 'upgrade_required',
      minRuntimeVersion: minVersion,
    }
  }

  const [major, minor, patch] = clientVersion.split('.').map(Number)
  const [minMajor, minMinor, minPatch] = minVersion.split('.').map(Number)

  if (
    major < minMajor ||
    (major === minMajor && minor < minMinor) ||
    (major === minMajor && minor === minMinor && patch < minPatch)
  ) {
    return {
      allowed: false,
      decision: 'upgrade_required',
      minRuntimeVersion: minVersion,
    }
  }

  return { allowed: true }
}

/**
 * Get minimum versions from environment.
 */
export function getMinimumVersions(): {
  extension: string
  runtime: string
} {
  return {
    extension: process.env.REQUIRED_MIN_EXTENSION_VERSION || process.env.MIN_EXT_VERSION || '1.0.0',
    runtime: process.env.REQUIRED_MIN_RUNTIME_VERSION || '1.0.0',
  }
}
