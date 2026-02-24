/**
 * V9 — Browser Task Templates (Deterministic)
 * Maps common tasks to selector actions WITHOUT free-form selectors
 * Minimal and safe templates only
 */

export type BrowserTaskTemplate =
  | 'gmail_archive'
  | 'gmail_label'
  | 'gmail_mark_read'
  | 'gmail_search'
  | 'gmail_open_thread'
  | 'jira_comment'
  | 'jira_transition'
  | 'jira_assign'
  | 'jira_add_label'
  | 'zendesk_internal_note'
  | 'zendesk_public_reply'
  | 'zendesk_tag'
  | 'stripe_view_page'

export interface BrowserTemplateAction {
  template: BrowserTaskTemplate
  selector_id: string // Must be from registry
  action: 'click' | 'type' | 'select' | 'navigate'
  value?: string
  requires_confirm_once?: boolean
}

/**
 * Browser task templates (deterministic, safe)
 */
const BROWSER_TEMPLATES: Record<BrowserTaskTemplate, BrowserTemplateAction[]> = {
  // Gmail templates (no password entry)
  gmail_archive: [
    { template: 'gmail_archive', selector_id: 'gmail_archive_button', action: 'click' },
  ],
  gmail_label: [
    { template: 'gmail_label', selector_id: 'gmail_label_menu', action: 'click' },
    { template: 'gmail_label', selector_id: 'gmail_label_input', action: 'type', value: '{{label}}' },
    { template: 'gmail_label', selector_id: 'gmail_label_apply', action: 'click' },
  ],
  gmail_mark_read: [
    { template: 'gmail_mark_read', selector_id: 'gmail_mark_read_button', action: 'click' },
  ],
  gmail_search: [
    { template: 'gmail_search', selector_id: 'gmail_search_box', action: 'type', value: '{{query}}' },
    { template: 'gmail_search', selector_id: 'gmail_search_submit', action: 'click' },
  ],
  gmail_open_thread: [
    { template: 'gmail_open_thread', selector_id: 'gmail_thread_link', action: 'click' },
  ],
  
  // Jira templates
  jira_comment: [
    { template: 'jira_comment', selector_id: 'jira_comment_input', action: 'type', value: '{{comment}}' },
    { template: 'jira_comment', selector_id: 'jira_comment_submit', action: 'click' },
  ],
  jira_transition: [
    { template: 'jira_transition', selector_id: 'jira_transition_menu', action: 'click' },
    { template: 'jira_transition', selector_id: 'jira_transition_option', action: 'click', value: '{{state}}' },
  ],
  jira_assign: [
    { template: 'jira_assign', selector_id: 'jira_assign_button', action: 'click' },
    { template: 'jira_assign', selector_id: 'jira_assign_input', action: 'type', value: '{{assignee}}' },
    { template: 'jira_assign', selector_id: 'jira_assign_confirm', action: 'click' },
  ],
  jira_add_label: [
    { template: 'jira_add_label', selector_id: 'jira_labels_input', action: 'type', value: '{{label}}' },
    { template: 'jira_add_label', selector_id: 'jira_labels_apply', action: 'click' },
  ],
  
  // Zendesk templates
  zendesk_internal_note: [
    { template: 'zendesk_internal_note', selector_id: 'zendesk_internal_note_tab', action: 'click' },
    { template: 'zendesk_internal_note', selector_id: 'zendesk_note_input', action: 'type', value: '{{note}}' },
    { template: 'zendesk_internal_note', selector_id: 'zendesk_note_submit', action: 'click' },
  ],
  zendesk_public_reply: [
    { template: 'zendesk_public_reply', selector_id: 'zendesk_public_reply_tab', action: 'click' },
    { template: 'zendesk_public_reply', selector_id: 'zendesk_reply_input', action: 'type', value: '{{reply}}' },
    { template: 'zendesk_public_reply', selector_id: 'zendesk_reply_submit', action: 'click' },
    { template: 'zendesk_public_reply', selector_id: 'zendesk_reply_confirm', action: 'click', requires_confirm_once: true }, // Requires approval
  ],
  zendesk_tag: [
    { template: 'zendesk_tag', selector_id: 'zendesk_tags_input', action: 'type', value: '{{tag}}' },
    { template: 'zendesk_tag', selector_id: 'zendesk_tags_apply', action: 'click' },
  ],
  
  // Stripe templates (view-only, no destructive actions)
  stripe_view_page: [
    { template: 'stripe_view_page', selector_id: 'stripe_navigation', action: 'navigate', value: '{{page}}' },
  ],
}

/**
 * Get template actions for a task template
 */
export function getBrowserTemplateActions(template: BrowserTaskTemplate): BrowserTemplateAction[] {
  return BROWSER_TEMPLATES[template] || []
}

/**
 * Detect layout_changed: if selector fails twice, stop
 */
export interface LayoutChangeDetection {
  selector_failed_count: number
  last_failure_reason?: 'selector_missing' | 'timeout'
}

export function detectLayoutChanged(detection: LayoutChangeDetection): boolean {
  return detection.selector_failed_count >= 2
}

/**
 * Create approval for layout_changed
 */
export function createLayoutChangedApprovalMessage(): string {
  return 'Site layout changed. Update required.'
}

/**
 * Check if manual login required (auth wall detected)
 */
export function detectManualLoginRequired(
  currentUrl: string,
  detectedAuthWall: boolean
): { required: boolean; resumeUrl?: string; handoffCode?: string } {
  if (!detectedAuthWall) {
    return { required: false }
  }
  
  // Generate resume URL and handoff code
  const handoffCode = `handoff-${Date.now()}-${Math.random().toString(36).substring(7)}`
  const resumeUrl = `/public/install?pair=1&resume=${encodeURIComponent(currentUrl)}&code=${handoffCode}`
  
  return {
    required: true,
    resumeUrl,
    handoffCode,
  }
}

/**
 * Never show password fields; never request password
 */
export function isPasswordField(selector: string): boolean {
  const passwordIndicators = ['password', 'passwd', 'pwd', 'secret', 'auth']
  return passwordIndicators.some((indicator) => selector.toLowerCase().includes(indicator))
}

export function shouldBlockPasswordField(selector: string): boolean {
  return isPasswordField(selector)
}
