/**
 * POLICY PRESETS — Server-side templates for execution scopes and budgets
 * 
 * Policy presets layer on top of scopes/budgets to provide common configurations.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { recordFeedEvent } from './feed-writer'

export type PolicyPreset = 'safe_only' | 'safe_ticket_hygiene' | 'safe_financial_metadata'

export interface PolicyPresetConfig {
  name: string
  description: string
  scopes: {
    allowedPlanes: string[]
    allowedActionKeys: string[]
  }
  budgets?: {
    max_actions_per_hour?: number
    max_actions_per_day?: number
  }
}

const PRESETS: Record<PolicyPreset, PolicyPresetConfig> = {
  safe_only: {
    name: 'Safe Only',
    description: 'Non-destructive actions only: comment, note, message, attach_reference, repair_drift',
    scopes: {
      allowedPlanes: ['connectors', 'sidecar', 'runtime_node'],
      allowedActionKeys: [
        'comment',
        'note',
        'message',
        'attach_reference',
        'repair_drift',
        'add_reaction',
        'reply_in_thread',
      ],
    },
    budgets: {
      max_actions_per_hour: 30,
      max_actions_per_day: 500,
    },
  },
  safe_ticket_hygiene: {
    name: 'Safe + Ticket Hygiene',
    description: 'Safe actions plus ticket management: assign, set priority, set tags, set assignee',
    scopes: {
      allowedPlanes: ['connectors', 'sidecar'],
      allowedActionKeys: [
        'comment',
        'note',
        'message',
        'attach_reference',
        'repair_drift',
        'assign_issue',
        'set_priority',
        'set_tags',
        'set_assignee',
        'addLabelToMessage',
        'addMetadata',
      ],
    },
    budgets: {
      max_actions_per_hour: 50,
      max_actions_per_day: 800,
    },
  },
  safe_financial_metadata: {
    name: 'Safe + Financial Metadata',
    description: 'Safe actions plus financial metadata updates (no payments)',
    scopes: {
      allowedPlanes: ['connectors'],
      allowedActionKeys: [
        'comment',
        'note',
        'message',
        'attach_reference',
        'repair_drift',
        'addMetadata',
        'set_tags',
      ],
    },
    budgets: {
      max_actions_per_hour: 40,
      max_actions_per_day: 600,
    },
  },
}

/**
 * Apply policy preset to organization.
 * Writes to execution_scopes_* and budgets tables.
 * Logged in feed.
 */
export async function applyPolicyPreset(
  supabase: SupabaseClient,
  organizationId: string,
  preset: PolicyPreset,
  connectionId?: string,
  deviceId?: string
): Promise<{ success: boolean; error?: string }> {
  const config = PRESETS[preset]
  if (!config) {
    return { success: false, error: 'Invalid preset' }
  }

  try {
    // Apply to connection if provided
    if (connectionId) {
      await supabase
        .from('execution_scopes_connections')
        .upsert(
          {
            connection_id: connectionId,
            scopes_json: {
              allowed_planes: config.scopes.allowedPlanes,
              allowed_action_keys: config.scopes.allowedActionKeys,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'connection_id' }
        )
    }

    // Apply to device if provided
    if (deviceId) {
      await supabase
        .from('execution_scopes_devices')
        .upsert(
          {
            organization_id: organizationId,
            device_id: deviceId,
            scopes_json: {
              allowed_planes: config.scopes.allowedPlanes,
              allowed_action_keys: config.scopes.allowedActionKeys,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id,device_id' }
        )
    }

    // Apply budgets if specified
    if (config.budgets) {
      await supabase
        .from('org_execution_budgets')
        .upsert(
          {
            organization_id: organizationId,
            max_actions_per_hour: config.budgets.max_actions_per_hour,
            max_actions_per_day: config.budgets.max_actions_per_day,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'organization_id' }
        )
    }

    // Log in feed
    await recordFeedEvent(supabase, {
      organizationId,
      sourceType: 'runtime',
      humanSummary: `Policy preset "${config.name}" applied.`,
      status: 'info',
    })

    return { success: true }
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

/**
 * Get available policy presets.
 */
export function getPolicyPresets(): PolicyPresetConfig[] {
  return Object.values(PRESETS)
}
