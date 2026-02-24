/**
 * Phase 42 — Execution scopes. isActionAllowedByScopes, isPlaneAllowedByScopes.
 */

import { describe, it, expect } from 'vitest'
import {
  isActionAllowedByScopes,
  isPlaneAllowedByScopes,
  type ScopeBinding,
} from '@/lib/execution/scopes'

describe('execution scopes', () => {
  const bindingsAllowConnectors: ScopeBinding[] = [
    {
      scopeId: 's1',
      enabled: true,
      allowedPlanes: ['connectors'],
      allowedActionKeys: ['repair_drift', 'message'],
    },
  ]

  const bindingsAllowAllPlanes: ScopeBinding[] = [
    {
      scopeId: 's2',
      enabled: true,
      allowedPlanes: [],
      allowedActionKeys: [],
    },
  ]

  const bindingsDisabled: ScopeBinding[] = [
    {
      scopeId: 's3',
      enabled: false,
      allowedPlanes: ['connectors', 'sidecar'],
      allowedActionKeys: ['repair_drift'],
    },
  ]

  describe('isPlaneAllowedByScopes', () => {
    it('allows plane when binding has that plane', () => {
      expect(isPlaneAllowedByScopes('connectors', bindingsAllowConnectors)).toBe(true)
    })
    it('denies plane when no binding allows it', () => {
      expect(isPlaneAllowedByScopes('sidecar', bindingsAllowConnectors)).toBe(false)
    })
    it('allows any plane when allowedPlanes is empty (allow-all)', () => {
      expect(isPlaneAllowedByScopes('connectors', bindingsAllowAllPlanes)).toBe(true)
      expect(isPlaneAllowedByScopes('sidecar', bindingsAllowAllPlanes)).toBe(true)
    })
    it('denies when bindings are disabled', () => {
      expect(isPlaneAllowedByScopes('connectors', bindingsDisabled)).toBe(false)
    })
    it('denies when bindings array is empty', () => {
      expect(isPlaneAllowedByScopes('connectors', [])).toBe(false)
    })
  })

  describe('isActionAllowedByScopes', () => {
    it('allows (plane, action) when binding allows both', () => {
      expect(isActionAllowedByScopes('connectors', 'repair_drift', bindingsAllowConnectors)).toBe(true)
      expect(isActionAllowedByScopes('connectors', 'message', bindingsAllowConnectors)).toBe(true)
    })
    it('denies when plane not in allowed planes', () => {
      expect(isActionAllowedByScopes('sidecar', 'repair_drift', bindingsAllowConnectors)).toBe(false)
    })
    it('denies when action not in allowed action keys', () => {
      expect(isActionAllowedByScopes('connectors', 'other_action', bindingsAllowConnectors)).toBe(false)
    })
    it('allows when allowedPlanes and allowedActionKeys are empty (allow-all)', () => {
      expect(isActionAllowedByScopes('connectors', 'repair_drift', bindingsAllowAllPlanes)).toBe(true)
    })
    it('denies when bindings empty', () => {
      expect(isActionAllowedByScopes('connectors', 'repair_drift', [])).toBe(false)
    })
  })
})
