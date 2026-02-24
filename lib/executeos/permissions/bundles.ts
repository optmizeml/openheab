/**
 * Permission Bundles (Phase 5)
 * Predefined scopes for one-tap UX: Email+Calendar, Browser (this site), CRM/PM.
 */

import type { PermissionScope } from '@/components/executeos/permission-card'

export type PermissionBundleId = 'email_calendar' | 'browser_site' | 'crm_updates'

export interface PermissionBundle {
  id: PermissionBundleId
  title: string
  description: string
  whyWeNeedThis: string
  scope: PermissionScope
  durationOptions: Array<'this_thread' | '24hours' | 'forever'>
}

export const PERMISSION_BUNDLES: Record<PermissionBundleId, PermissionBundle> = {
  email_calendar: {
    id: 'email_calendar',
    title: 'Email + Calendar',
    description: 'Send emails and create or update calendar events.',
    whyWeNeedThis: 'To act on your behalf for outreach and scheduling.',
    scope: { service: 'gmail,calendar', rateLimits: { perHour: 30, perDay: 100 } },
    durationOptions: ['this_thread', '24hours', 'forever'],
  },
  browser_site: {
    id: 'browser_site',
    title: 'Browser automation (this site only)',
    description: 'Fill forms, click, and submit on the current site only.',
    whyWeNeedThis: 'To complete the task you asked for on this website.',
    scope: { service: 'browser', task: 'current_site_only', rateLimits: { perHour: 20, perDay: 50 } },
    durationOptions: ['this_thread', '24hours', 'forever'],
  },
  crm_updates: {
    id: 'crm_updates',
    title: 'CRM / PM updates',
    description: 'Update HubSpot, Jira, Notion, or other connected tools.',
    whyWeNeedThis: 'To sync outcomes and update records in your tools.',
    scope: { service: 'crm,notion,jira', rateLimits: { perHour: 20, perDay: 100 } },
    durationOptions: ['this_thread', '24hours', 'forever'],
  },
}

export function getBundle(bundleId: PermissionBundleId): PermissionBundle {
  return PERMISSION_BUNDLES[bundleId]
}
