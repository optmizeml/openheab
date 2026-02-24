/**
 * V7 — Runtime Not Suggested First Test
 */

import { describe, it, expect } from 'vitest'
import { shouldSuggestRuntimeNode } from '@/lib/execution/v7-runtime-friction'
import { DEV_WORKSPACE_SUBJECT_TYPE } from '@/lib/operator/dev-workspace-profile'

describe('V7 Runtime Friction Reduction', () => {
  it('should not suggest runtime in solo mode unless dev_workspace', async () => {
    const mockSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { profile_type: 'solo' },
            }),
          }),
        }),
      }),
    } as any

    // Solo mode, not dev_workspace
    const result1 = await shouldSuggestRuntimeNode(mockSupabase, 'org-id', 'billing')
    expect(result1).toBe(false)

    // Solo mode, dev_workspace
    const result2 = await shouldSuggestRuntimeNode(mockSupabase, 'org-id', DEV_WORKSPACE_SUBJECT_TYPE)
    expect(result2).toBe(true)
  })

  it('should suggest runtime for business/enterprise', async () => {
    const mockSupabase = {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: { profile_type: 'business' },
            }),
          }),
        }),
      }),
    } as any

    const result = await shouldSuggestRuntimeNode(mockSupabase, 'org-id', 'billing')
    expect(result).toBe(true)
  })
})
