/**
 * PHASE 1: Domain Router Map
 * 
 * Defines domain-specific handling for 25+ domains
 */

export interface DomainConfig {
  minimumRequiredFields: string[]
  defaultOutcomeContract: {
    acceptanceCriteria: string[]
    verificationMethod: 'self' | 'system' | 'user' | 'third_party'
    proofRequirements: string[]
  }
  defaultProofExpectations: string[]
  defaultDeliverableFormat: {
    type: 'script' | 'plan' | 'assets' | 'checklist' | 'spec' | 'content'
    structure: string[]
  }
}

export const DOMAIN_MAP: Record<string, DomainConfig> = {
  sales: {
    minimumRequiredFields: ['target_audience', 'offer'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Script created', 'Objections handled', 'Close included'],
      verificationMethod: 'self',
      proofRequirements: ['Script content', 'Variants generated'],
    },
    defaultProofExpectations: ['Script text', 'Variants count'],
    defaultDeliverableFormat: {
      type: 'script',
      structure: ['Opener variants', 'Objections', 'Closes', 'Tone options', '30-sec version', '2-min version'],
    },
  },
  marketing: {
    minimumRequiredFields: ['channel', 'goal'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Strategy created', 'Content planned', 'Tracking setup'],
      verificationMethod: 'system',
      proofRequirements: ['Strategy document', 'Content calendar', 'Tracking plan'],
    },
    defaultProofExpectations: ['Strategy doc', '7-day content plan', 'Ads angles'],
    defaultDeliverableFormat: {
      type: 'plan',
      structure: ['Channel strategy', '7-day content', 'Ads angles', 'Tracking plan'],
    },
  },
  content: {
    minimumRequiredFields: ['topic', 'format'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Content created', 'Formatted correctly'],
      verificationMethod: 'self',
      proofRequirements: ['Content text', 'Format applied'],
    },
    defaultProofExpectations: ['Content text', 'Word count'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Title', 'Body', 'CTA', 'SEO tags'],
    },
  },
  recruiting: {
    minimumRequiredFields: ['role', 'requirements'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Job description created', 'Sourcing plan made'],
      verificationMethod: 'self',
      proofRequirements: ['Job description', 'Sourcing channels'],
    },
    defaultProofExpectations: ['Job description', 'Sourcing plan'],
    defaultDeliverableFormat: {
      type: 'plan',
      structure: ['Job description', 'Sourcing channels', 'Interview plan'],
    },
  },
  admin: {
    minimumRequiredFields: ['task_type'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Task completed', 'Documentation created'],
      verificationMethod: 'system',
      proofRequirements: ['Task completion', 'Documentation link'],
    },
    defaultProofExpectations: ['Calendar events', 'Docs created', 'Checklists'],
    defaultDeliverableFormat: {
      type: 'checklist',
      structure: ['Calendars', 'Docs', 'Follow-ups', 'Auto-reminders'],
    },
  },
  finance_ops: {
    minimumRequiredFields: ['operation_type'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Operation completed', 'Records updated'],
      verificationMethod: 'system',
      proofRequirements: ['Transaction ID', 'Record update'],
    },
    defaultProofExpectations: ['Transaction ID', 'Record link'],
    defaultDeliverableFormat: {
      type: 'spec',
      structure: ['Transaction details', 'Record updates', 'Confirmation'],
    },
  },
  ecommerce_ops: {
    minimumRequiredFields: ['store', 'operation'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Operation completed', 'Products/orders updated'],
      verificationMethod: 'third_party',
      proofRequirements: ['Store confirmation', 'Product/order ID'],
    },
    defaultProofExpectations: ['Store confirmation', 'Product/order ID'],
    defaultDeliverableFormat: {
      type: 'assets',
      structure: ['Product updates', 'Order updates', 'Inventory changes'],
    },
  },
  customer_support: {
    minimumRequiredFields: ['issue_type', 'customer'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Response created', 'Ticket updated'],
      verificationMethod: 'system',
      proofRequirements: ['Response text', 'Ticket ID'],
    },
    defaultProofExpectations: ['Response text', 'Ticket ID'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Response', 'Follow-up plan', 'Escalation if needed'],
    },
  },
  product_mgmt: {
    minimumRequiredFields: ['feature', 'priority'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Spec created', 'Plan made'],
      verificationMethod: 'self',
      proofRequirements: ['Spec document', 'Plan document'],
    },
    defaultProofExpectations: ['Spec doc', 'Plan doc'],
    defaultDeliverableFormat: {
      type: 'spec',
      structure: ['Feature spec', 'Implementation plan', 'Success metrics'],
    },
  },
  engineering_mgmt: {
    minimumRequiredFields: ['task', 'priority'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Task planned', 'Resources allocated'],
      verificationMethod: 'system',
      proofRequirements: ['Task plan', 'Resource allocation'],
    },
    defaultProofExpectations: ['Task plan', 'Resource allocation'],
    defaultDeliverableFormat: {
      type: 'plan',
      structure: ['Task breakdown', 'Resource allocation', 'Timeline'],
    },
  },
  legal_lite_docs: {
    minimumRequiredFields: ['document_type', 'purpose'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Document created', 'Reviewed'],
      verificationMethod: 'user',
      proofRequirements: ['Document text', 'Review confirmation'],
    },
    defaultProofExpectations: ['Document text', 'Review status'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Document draft', 'Key clauses', 'Review notes'],
    },
  },
  student_work_support: {
    minimumRequiredFields: ['subject', 'task_type'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Study materials created', 'No cheating'],
      verificationMethod: 'self',
      proofRequirements: ['Study materials', 'Learning plan'],
    },
    defaultProofExpectations: ['Study materials', 'Learning plan'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Study guide', 'Practice problems', 'Learning plan'],
    },
  },
  personal_errands: {
    minimumRequiredFields: ['task'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Task completed', 'Confirmation received'],
      verificationMethod: 'system',
      proofRequirements: ['Task completion', 'Confirmation'],
    },
    defaultProofExpectations: ['Task completion', 'Confirmation'],
    defaultDeliverableFormat: {
      type: 'checklist',
      structure: ['Task steps', 'Confirmation', 'Follow-up if needed'],
    },
  },
  travel: {
    minimumRequiredFields: ['destination', 'dates'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Itinerary created', 'Bookings made'],
      verificationMethod: 'third_party',
      proofRequirements: ['Itinerary', 'Booking confirmations'],
    },
    defaultProofExpectations: ['Itinerary', 'Booking confirmations'],
    defaultDeliverableFormat: {
      type: 'plan',
      structure: ['Itinerary', 'Bookings', 'Checklist'],
    },
  },
  research: {
    minimumRequiredFields: ['topic', 'depth'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Research completed', 'Sources cited'],
      verificationMethod: 'self',
      proofRequirements: ['Research document', 'Sources list'],
    },
    defaultProofExpectations: ['Research doc', 'Sources list'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Research summary', 'Key findings', 'Sources'],
    },
  },
  outreach: {
    minimumRequiredFields: ['target', 'message'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Outreach sent', 'Responses tracked'],
      verificationMethod: 'system',
      proofRequirements: ['Sent confirmation', 'Response tracking'],
    },
    defaultProofExpectations: ['Sent confirmation', 'Response count'],
    defaultDeliverableFormat: {
      type: 'script',
      structure: ['Message variants', 'Send plan', 'Response tracking'],
    },
  },
  crm_ops: {
    minimumRequiredFields: ['operation', 'records'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['CRM updated', 'Records synced'],
      verificationMethod: 'system',
      proofRequirements: ['Update confirmation', 'Record IDs'],
    },
    defaultProofExpectations: ['Update confirmation', 'Record IDs'],
    defaultDeliverableFormat: {
      type: 'spec',
      structure: ['Update plan', 'Record changes', 'Sync confirmation'],
    },
  },
  project_mgmt: {
    minimumRequiredFields: ['project', 'goal'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Project planned', 'Tasks created'],
      verificationMethod: 'system',
      proofRequirements: ['Project plan', 'Task IDs'],
    },
    defaultProofExpectations: ['Project plan', 'Task IDs'],
    defaultDeliverableFormat: {
      type: 'plan',
      structure: ['Project plan', 'Task breakdown', 'Timeline'],
    },
  },
  analytics: {
    minimumRequiredFields: ['metric', 'timeframe'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Report generated', 'Insights extracted'],
      verificationMethod: 'system',
      proofRequirements: ['Report link', 'Key insights'],
    },
    defaultProofExpectations: ['Report link', 'Key insights'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Report', 'Key insights', 'Recommendations'],
    },
  },
  business_creation: {
    minimumRequiredFields: ['idea', 'market'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Business plan created', 'Assets generated'],
      verificationMethod: 'self',
      proofRequirements: ['Business plan', 'Asset list'],
    },
    defaultProofExpectations: ['Business plan', 'Asset list'],
    defaultDeliverableFormat: {
      type: 'assets',
      structure: ['Name', 'Offer', 'ICP', 'Pricing', 'Landing copy', 'Funnel steps', 'Outreach scripts', 'First 10 leads plan'],
    },
  },
  social_media: {
    minimumRequiredFields: ['platform', 'content_type'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Content created', 'Posted or scheduled'],
      verificationMethod: 'third_party',
      proofRequirements: ['Content text', 'Post ID or schedule confirmation'],
    },
    defaultProofExpectations: ['Content text', 'Post ID'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Content', 'Hashtags', 'Posting schedule'],
    },
  },
  email_marketing: {
    minimumRequiredFields: ['campaign_type', 'audience'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Campaign created', 'Sent or scheduled'],
      verificationMethod: 'system',
      proofRequirements: ['Campaign ID', 'Send confirmation'],
    },
    defaultProofExpectations: ['Campaign ID', 'Send confirmation'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Email content', 'Subject lines', 'Send schedule'],
    },
  },
  data_entry: {
    minimumRequiredFields: ['data_type', 'destination'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Data entered', 'Verified'],
      verificationMethod: 'system',
      proofRequirements: ['Entry confirmation', 'Verification'],
    },
    defaultProofExpectations: ['Entry confirmation', 'Verification'],
    defaultDeliverableFormat: {
      type: 'spec',
      structure: ['Data format', 'Entry plan', 'Verification steps'],
    },
  },
  scheduling: {
    minimumRequiredFields: ['event_type', 'participants'],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Event scheduled', 'Invites sent'],
      verificationMethod: 'system',
      proofRequirements: ['Event ID', 'Invite confirmations'],
    },
    defaultProofExpectations: ['Event ID', 'Invite confirmations'],
    defaultDeliverableFormat: {
      type: 'plan',
      structure: ['Event details', 'Invite list', 'Confirmation'],
    },
  },
  other: {
    minimumRequiredFields: [],
    defaultOutcomeContract: {
      acceptanceCriteria: ['Task completed'],
      verificationMethod: 'self',
      proofRequirements: ['Completion confirmation'],
    },
    defaultProofExpectations: ['Completion confirmation'],
    defaultDeliverableFormat: {
      type: 'content',
      structure: ['Result', 'Next steps'],
    },
  },
}

/**
 * Get domain router map
 */
export function getDomainRouterMap(): Record<string, DomainConfig> {
  return DOMAIN_MAP
}

/**
 * Get domain config
 */
export function getDomainConfig(domain: string): DomainConfig {
  return DOMAIN_MAP[domain] || DOMAIN_MAP['other']
}
