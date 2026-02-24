/**
 * Tests for Version Check Enforcement (v1.10.1)
 * 
 * Tests version compatibility checks for extension and runtime.
 */

import { describe, it, expect, beforeEach } from 'vitest'
import {
  checkExtensionVersion,
  checkRuntimeVersion,
  getMinimumVersions,
} from '@/lib/execution/version-check'

describe('Version Check Enforcement', () => {
  beforeEach(() => {
    delete process.env.REQUIRED_MIN_EXTENSION_VERSION
    delete process.env.REQUIRED_MIN_RUNTIME_VERSION
    delete process.env.MIN_EXT_VERSION
  })

  it('allows compatible extension version', () => {
    const result = checkExtensionVersion('1.2.3', '1.0.0')
    expect(result.allowed).toBe(true)
  })

  it('blocks outdated extension version', () => {
    const result = checkExtensionVersion('0.9.0', '1.0.0')
    expect(result.allowed).toBe(false)
    expect(result.decision).toBe('upgrade_required')
    expect(result.minExtensionVersion).toBe('1.0.0')
  })

  it('blocks extension version with lower minor', () => {
    const result = checkExtensionVersion('1.0.5', '1.1.0')
    expect(result.allowed).toBe(false)
  })

  it('blocks extension version with lower patch', () => {
    const result = checkExtensionVersion('1.1.0', '1.1.1')
    expect(result.allowed).toBe(false)
  })

  it('requires upgrade when version header is missing', () => {
    const result = checkExtensionVersion(null, '1.0.0')
    expect(result.allowed).toBe(false)
    expect(result.decision).toBe('upgrade_required')
  })

  it('allows compatible runtime version', () => {
    const result = checkRuntimeVersion('2.0.0', '1.0.0')
    expect(result.allowed).toBe(true)
  })

  it('blocks outdated runtime version', () => {
    const result = checkRuntimeVersion('0.5.0', '1.0.0')
    expect(result.allowed).toBe(false)
    expect(result.decision).toBe('upgrade_required')
    expect(result.minRuntimeVersion).toBe('1.0.0')
  })

  it('gets minimum versions from environment', () => {
    process.env.REQUIRED_MIN_EXTENSION_VERSION = '2.0.0'
    process.env.REQUIRED_MIN_RUNTIME_VERSION = '1.5.0'

    const versions = getMinimumVersions()
    expect(versions.extension).toBe('2.0.0')
    expect(versions.runtime).toBe('1.5.0')
  })

  it('falls back to MIN_EXT_VERSION for extension', () => {
    process.env.MIN_EXT_VERSION = '1.9.0'
    delete process.env.REQUIRED_MIN_EXTENSION_VERSION

    const versions = getMinimumVersions()
    expect(versions.extension).toBe('1.9.0')
  })

  it('defaults to 1.0.0 when no env vars set', () => {
    const versions = getMinimumVersions()
    expect(versions.extension).toBe('1.0.0')
    expect(versions.runtime).toBe('1.0.0')
  })
})
