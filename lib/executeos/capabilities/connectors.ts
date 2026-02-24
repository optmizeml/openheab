/**
 * Connector Pack Capabilities
 * Phase 6: Connector Pack
 * 
 * - Notion: create_page, update_page, append_block
 * - Trello: create_task, move_task, comment
 * - HubSpot/Pipedrive: create/update contact, create/update deal
 * - Webhooks: send_webhook (escape hatch)
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../engine'

// Notion Create Page
export const notionCreatePage = defineCapability({
  id: 'notion.create_page',
  description: 'Create a Notion page',
  inputSchema: z.object({
    parentId: z.string(),
    title: z.string(),
    content: z.array(z.object({
      type: z.string(),
      content: z.any(),
    })).optional(),
  }),
  outputSchema: z.object({
    pageId: z.string(),
    pageUrl: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'notion',
    scopes: [], // Notion uses integration tokens
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: notionConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'notion')
      .eq('status', 'connected')
      .single()

    if (!notionConfig || !notionConfig.access_token) {
      return {
        allowed: false,
        reason: 'Notion not connected',
        requiresIntegration: 'notion',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create Notion page: ${input.title}`,
      description: `In: ${input.parentId}`,
      riskLevel: 'low',
      actionType: 'notion',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: notionConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'notion')
      .eq('status', 'connected')
      .single()

    if (!notionConfig || !notionConfig.access_token) {
      throw new Error('Notion not connected')
    }

    // Notion API
    const response = await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${notionConfig.access_token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        parent: {
          page_id: input.parentId,
        },
        properties: {
          title: {
            title: [
              {
                text: {
                  content: input.title,
                },
              },
            ],
          },
        },
        children: input.content?.map(block => ({
          object: 'block',
          type: block.type,
          [block.type]: block.content,
        })) || [],
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`Notion API error: ${error.message || response.statusText}`)
    }

    const result = await response.json()

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Notion page created: ${input.title}`,
      data: { stepId: context.stepId, pageId: result.id },
    })

    return {
      pageId: result.id,
      pageUrl: result.url || `https://notion.so/${result.id.replace(/-/g, '')}`,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `notion_create_${input.parentId}_${input.title}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'notion.create_page',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        parentId: input.parentId,
        title: input.title,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Notion Update Page
export const notionUpdatePage = defineCapability({
  id: 'notion.update_page',
  description: 'Update a Notion page',
  inputSchema: z.object({
    pageId: z.string(),
    title: z.string().optional(),
    content: z.array(z.object({
      type: z.string(),
      content: z.any(),
    })).optional(),
  }),
  outputSchema: z.object({
    pageId: z.string(),
    updated: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'notion',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: notionConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'notion')
      .eq('status', 'connected')
      .single()

    if (!notionConfig || !notionConfig.access_token) {
      return {
        allowed: false,
        reason: 'Notion not connected',
        requiresIntegration: 'notion',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Update Notion page: ${input.pageId}`,
      description: input.title ? `New title: ${input.title}` : 'Update content',
      riskLevel: 'low',
      actionType: 'notion',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: notionConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'notion')
      .eq('status', 'connected')
      .single()

    if (!notionConfig || !notionConfig.access_token) {
      throw new Error('Notion not connected')
    }

    const updateBody: any = {}

    if (input.title) {
      updateBody.properties = {
        title: {
          title: [
            {
              text: {
                content: input.title,
              },
            },
          ],
        },
      }
    }

    const response = await fetch(`https://api.notion.com/v1/pages/${input.pageId}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${notionConfig.access_token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updateBody),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`Notion API error: ${error.message || response.statusText}`)
    }

    // If content provided, append blocks
    if (input.content && input.content.length > 0) {
      const appendResponse = await fetch(`https://api.notion.com/v1/blocks/${input.pageId}/children`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${notionConfig.access_token}`,
          'Notion-Version': '2022-06-28',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          children: input.content.map(block => ({
            object: 'block',
            type: block.type,
            [block.type]: block.content,
          })),
        }),
      })

      if (!appendResponse.ok) {
        const error = await appendResponse.json().catch(() => ({ message: 'Unknown error' }))
        throw new Error(`Notion append error: ${error.message || appendResponse.statusText}`)
      }
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Notion page updated: ${input.pageId}`,
      data: { stepId: context.stepId, pageId: input.pageId },
    })

    return {
      pageId: input.pageId,
      updated: true,
    }
  },

  idempotencyKey(context, input) {
    return `notion_update_${input.pageId}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'notion.update_page',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        pageId: input.pageId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Notion Append Block
export const notionAppendBlock = defineCapability({
  id: 'notion.append_block',
  description: 'Append a block to a Notion page',
  inputSchema: z.object({
    pageId: z.string(),
    block: z.object({
      type: z.string(),
      content: z.any(),
    }),
  }),
  outputSchema: z.object({
    pageId: z.string(),
    blockId: z.string(),
    appended: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'notion',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: notionConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'notion')
      .eq('status', 'connected')
      .single()

    if (!notionConfig || !notionConfig.access_token) {
      return {
        allowed: false,
        reason: 'Notion not connected',
        requiresIntegration: 'notion',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Append block to Notion page`,
      description: `Type: ${input.block.type}`,
      riskLevel: 'low',
      actionType: 'notion',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: notionConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'notion')
      .eq('status', 'connected')
      .single()

    if (!notionConfig || !notionConfig.access_token) {
      throw new Error('Notion not connected')
    }

    const response = await fetch(`https://api.notion.com/v1/blocks/${input.pageId}/children`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${notionConfig.access_token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        children: [
          {
            object: 'block',
            type: input.block.type,
            [input.block.type]: input.block.content,
          },
        ],
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`Notion API error: ${error.message || response.statusText}`)
    }

    const result = await response.json()
    const blockId = result.results?.[0]?.id || ''

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Block appended to Notion page`,
      data: { stepId: context.stepId, pageId: input.pageId, blockId },
    })

    return {
      pageId: input.pageId,
      blockId,
      appended: true,
    }
  },

  idempotencyKey(context, input) {
    return `notion_append_${input.pageId}_${input.block.type}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'notion.append_block',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        pageId: input.pageId,
        blockType: input.block.type,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Trello Create Card
export const trelloCreateCard = defineCapability({
  id: 'trello.create_card',
  description: 'Create a Trello card',
  inputSchema: z.object({
    listId: z.string(),
    name: z.string(),
    description: z.string().optional(),
    dueDate: z.string().optional(), // ISO datetime
  }),
  outputSchema: z.object({
    cardId: z.string(),
    cardUrl: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'trello',
    scopes: ['write'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: trelloConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'trello')
      .eq('status', 'connected')
      .single()

    if (!trelloConfig || !trelloConfig.access_token) {
      return {
        allowed: false,
        reason: 'Trello not connected',
        requiresIntegration: 'trello',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create Trello card: ${input.name}`,
      description: `In list: ${input.listId}`,
      riskLevel: 'low',
      actionType: 'trello',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: trelloConfig } = await supabase
      .from('oauth_connections')
      .select('access_token, access_token_secret')
      .eq('user_id', context.userId)
      .eq('provider', 'trello')
      .eq('status', 'connected')
      .single()

    if (!trelloConfig || !trelloConfig.access_token) {
      throw new Error('Trello not connected')
    }

    // Trello API
    const params = new URLSearchParams({
      key: process.env.TRELLO_API_KEY || '',
      token: trelloConfig.access_token,
      name: input.name,
      idList: input.listId,
      desc: input.description || '',
      due: input.dueDate || '',
    })

    const response = await fetch(`https://api.trello.com/1/cards?${params.toString()}`, {
      method: 'POST',
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Trello API error: ${error || response.statusText}`)
    }

    const result = await response.json()

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Trello card created: ${input.name}`,
      data: { stepId: context.stepId, cardId: result.id },
    })

    return {
      cardId: result.id,
      cardUrl: result.url || `https://trello.com/c/${result.shortLink}`,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `trello_create_${input.listId}_${input.name}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'trello.create_card',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        listId: input.listId,
        name: input.name,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Trello Move Card
export const trelloMoveCard = defineCapability({
  id: 'trello.move_card',
  description: 'Move a Trello card to another list',
  inputSchema: z.object({
    cardId: z.string(),
    listId: z.string(),
  }),
  outputSchema: z.object({
    cardId: z.string(),
    moved: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'trello',
    scopes: ['write'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: trelloConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'trello')
      .eq('status', 'connected')
      .single()

    if (!trelloConfig || !trelloConfig.access_token) {
      return {
        allowed: false,
        reason: 'Trello not connected',
        requiresIntegration: 'trello',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Move Trello card to list`,
      description: `Card: ${input.cardId} → List: ${input.listId}`,
      riskLevel: 'low',
      actionType: 'trello',
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: trelloConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'trello')
      .eq('status', 'connected')
      .single()

    if (!trelloConfig || !trelloConfig.access_token) {
      throw new Error('Trello not connected')
    }

    const params = new URLSearchParams({
      key: process.env.TRELLO_API_KEY || '',
      token: trelloConfig.access_token,
      idList: input.listId,
    })

    const response = await fetch(`https://api.trello.com/1/cards/${input.cardId}?${params.toString()}`, {
      method: 'PUT',
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Trello API error: ${error || response.statusText}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Trello card moved: ${input.cardId}`,
      data: { stepId: context.stepId, cardId: input.cardId },
    })

    return {
      cardId: input.cardId,
      moved: true,
    }
  },

  idempotencyKey(context, input) {
    return `trello_move_${input.cardId}_${input.listId}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'trello.move_card',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        cardId: input.cardId,
        listId: input.listId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Trello Comment
export const trelloComment = defineCapability({
  id: 'trello.comment',
  description: 'Add comment to Trello card',
  inputSchema: z.object({
    cardId: z.string(),
    text: z.string(),
  }),
  outputSchema: z.object({
    cardId: z.string(),
    commented: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'trello',
    scopes: ['write'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: trelloConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'trello')
      .eq('status', 'connected')
      .single()

    if (!trelloConfig || !trelloConfig.access_token) {
      return {
        allowed: false,
        reason: 'Trello not connected',
        requiresIntegration: 'trello',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Comment on Trello card`,
      description: `Card: ${input.cardId}`,
      content: input.text,
      riskLevel: 'low',
      actionType: 'trello',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: trelloConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'trello')
      .eq('status', 'connected')
      .single()

    if (!trelloConfig || !trelloConfig.access_token) {
      throw new Error('Trello not connected')
    }

    const params = new URLSearchParams({
      key: process.env.TRELLO_API_KEY || '',
      token: trelloConfig.access_token,
      text: input.text,
    })

    const response = await fetch(`https://api.trello.com/1/cards/${input.cardId}/actions/comments?${params.toString()}`, {
      method: 'POST',
    })

    if (!response.ok) {
      const error = await response.text()
      throw new Error(`Trello API error: ${error || response.statusText}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Commented on Trello card: ${input.cardId}`,
      data: { stepId: context.stepId, cardId: input.cardId },
    })

    return {
      cardId: input.cardId,
      commented: true,
    }
  },

  idempotencyKey(context, input) {
    return `trello_comment_${input.cardId}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'trello.comment',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        cardId: input.cardId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// HubSpot Create Contact
export const hubspotCreateContact = defineCapability({
  id: 'hubspot.create_contact',
  description: 'Create or update contact in HubSpot',
  inputSchema: z.object({
    email: z.string().email(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    company: z.string().optional(),
    phone: z.string().optional(),
  }),
  outputSchema: z.object({
    contactId: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'hubspot',
    scopes: ['contacts'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: hubspotConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'hubspot')
      .eq('status', 'connected')
      .single()

    if (!hubspotConfig || !hubspotConfig.access_token) {
      return {
        allowed: false,
        reason: 'HubSpot not connected',
        requiresIntegration: 'hubspot',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create HubSpot contact: ${input.email}`,
      description: `${input.firstName || ''} ${input.lastName || ''}`.trim() || 'New contact',
      riskLevel: 'low',
      actionType: 'crm',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: hubspotConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'hubspot')
      .eq('status', 'connected')
      .single()

    if (!hubspotConfig || !hubspotConfig.access_token) {
      throw new Error('HubSpot not connected')
    }

    // HubSpot API
    const response = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${hubspotConfig.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: {
          email: input.email,
          firstname: input.firstName,
          lastname: input.lastName,
          company: input.company,
          phone: input.phone,
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`HubSpot API error: ${error.message || response.statusText}`)
    }

    const result = await response.json()

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `HubSpot contact created: ${input.email}`,
      data: { stepId: context.stepId, contactId: result.id },
    })

    return {
      contactId: result.id,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `hubspot_contact_${input.email}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'hubspot.create_contact',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        email: input.email,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// HubSpot Update Contact
export const hubspotUpdateContact = defineCapability({
  id: 'hubspot.update_contact',
  description: 'Update contact in HubSpot',
  inputSchema: z.object({
    contactId: z.string(),
    email: z.string().email().optional(),
    firstName: z.string().optional(),
    lastName: z.string().optional(),
    company: z.string().optional(),
    phone: z.string().optional(),
  }),
  outputSchema: z.object({
    contactId: z.string(),
    updated: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'hubspot',
    scopes: ['contacts'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: hubspotConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'hubspot')
      .eq('status', 'connected')
      .single()

    if (!hubspotConfig || !hubspotConfig.access_token) {
      return {
        allowed: false,
        reason: 'HubSpot not connected',
        requiresIntegration: 'hubspot',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Update HubSpot contact: ${input.contactId}`,
      description: 'Update contact properties',
      riskLevel: 'low',
      actionType: 'crm',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: hubspotConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'hubspot')
      .eq('status', 'connected')
      .single()

    if (!hubspotConfig || !hubspotConfig.access_token) {
      throw new Error('HubSpot not connected')
    }

    const properties: Record<string, any> = {}
    if (input.email) properties.email = input.email
    if (input.firstName) properties.firstname = input.firstName
    if (input.lastName) properties.lastname = input.lastName
    if (input.company) properties.company = input.company
    if (input.phone) properties.phone = input.phone

    const response = await fetch(`https://api.hubapi.com/crm/v3/objects/contacts/${input.contactId}`, {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${hubspotConfig.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`HubSpot API error: ${error.message || response.statusText}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `HubSpot contact updated: ${input.contactId}`,
      data: { stepId: context.stepId, contactId: input.contactId },
    })

    return {
      contactId: input.contactId,
      updated: true,
    }
  },

  idempotencyKey(context, input) {
    return `hubspot_update_${input.contactId}_${Date.now()}`
  },

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'hubspot.update_contact',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        contactId: input.contactId,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// HubSpot Create Deal
export const hubspotCreateDeal = defineCapability({
  id: 'hubspot.create_deal',
  description: 'Create deal in HubSpot',
  inputSchema: z.object({
    dealName: z.string(),
    amount: z.number().optional(),
    contactId: z.string().optional(),
    stage: z.string().optional(),
  }),
  outputSchema: z.object({
    dealId: z.string(),
    created: z.boolean(),
  }),
  riskLevel: 'low',
  requires: [{
    provider: 'hubspot',
    scopes: ['deals'],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    const supabase = await createClient()
    const { data: hubspotConfig } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', context.userId)
      .eq('provider', 'hubspot')
      .eq('status', 'connected')
      .single()

    if (!hubspotConfig || !hubspotConfig.access_token) {
      return {
        allowed: false,
        reason: 'HubSpot not connected',
        requiresIntegration: 'hubspot',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Create HubSpot deal: ${input.dealName}`,
      description: input.amount ? `Amount: $${input.amount}` : 'New deal',
      riskLevel: 'low',
      actionType: 'crm',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    const { data: hubspotConfig } = await supabase
      .from('oauth_connections')
      .select('access_token')
      .eq('user_id', context.userId)
      .eq('provider', 'hubspot')
      .eq('status', 'connected')
      .single()

    if (!hubspotConfig || !hubspotConfig.access_token) {
      throw new Error('HubSpot not connected')
    }

    const properties: Record<string, any> = {
      dealname: input.dealName,
    }
    if (input.amount) properties.amount = input.amount.toString()
    if (input.stage) properties.dealstage = input.stage

    const response = await fetch('https://api.hubapi.com/crm/v3/objects/deals', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${hubspotConfig.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties,
        associations: input.contactId ? [
          {
            to: { id: input.contactId },
            types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 3 }], // Contact to Deal
          },
        ] : undefined,
      }),
    })

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: 'Unknown error' }))
      throw new Error(`HubSpot API error: ${error.message || response.statusText}`)
    }

    const result = await response.json()

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `HubSpot deal created: ${input.dealName}`,
      data: { stepId: context.stepId, dealId: result.id },
    })

    return {
      dealId: result.id,
      created: true,
    }
  },

  idempotencyKey(context, input) {
    return `hubspot_deal_${input.dealName}_${Date.now() - (Date.now() % (24 * 60 * 60 * 1000))}`
  },

  dedupeWindow: 24 * 60 * 60 * 1000, // 24 hours

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'hubspot.create_deal',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        dealName: input.dealName,
        amount: input.amount,
      },
      result: output,
      error,
      riskLevel: 'low',
    }
  },
})

// Webhook Send (Escape Hatch)
export const webhookSend = defineCapability({
  id: 'webhook.send',
  description: 'Send a webhook (escape hatch)',
  inputSchema: z.object({
    url: z.string().url(),
    method: z.enum(['GET', 'POST', 'PUT', 'DELETE']),
    headers: z.record(z.string()).optional(),
    body: z.any().optional(),
  }),
  outputSchema: z.object({
    statusCode: z.number(),
    response: z.any().optional(),
    sent: z.boolean(),
  }),
  riskLevel: 'high', // Requires approval
  requires: [], // No integration needed, but user must provide URL
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    // Always allowed, but requires approval due to high risk
    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Send webhook: ${input.method} ${input.url}`,
      description: input.body ? `Body: ${JSON.stringify(input.body).substring(0, 100)}...` : 'No body',
      url: input.url,
      riskLevel: 'high',
      actionType: 'webhook',
      editable: true,
    }
  },

  async execute(context, input) {
    const response = await fetch(input.url, {
      method: input.method,
      headers: {
        'Content-Type': 'application/json',
        ...input.headers,
      },
      body: input.body ? JSON.stringify(input.body) : undefined,
    })

    const statusCode = response.status
    let responseData: any

    try {
      responseData = await response.json()
    } catch {
      responseData = await response.text()
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Webhook sent: ${input.method} ${input.url}`,
      data: { stepId: context.stepId, statusCode },
    })

    return {
      statusCode,
      response: responseData,
      sent: true,
    }
  },

  idempotencyKey(context, input) {
    return `webhook_${input.method}_${input.url}_${JSON.stringify(input.body || {})}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'webhook.send',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        url: input.url,
        method: input.method,
      },
      result: output ? {
        statusCode: output.statusCode,
      } : undefined,
      error,
      riskLevel: 'high',
    }
  },
})
