export interface IdentityProfile {
  id: string
  user_id: string
  tone: string
  communication_style: string | null
  boundaries: Record<string, any>
  priorities: string[]
  risk_tolerance: string
  working_hours: {
    start: string
    end: string
    timezone: string
  }
  focus_blocks: Array<{ start: string; end: string; days?: string[] }>
  rules: string[]
  autopilot_enabled?: boolean
  autopilot_mode?: 'safe_autopilot' | 'approval_heavy' | 'full_autopilot'
  quiet_hours?: {
    enabled: boolean
    start: string
    end: string
  }
  created_at: string
  updated_at: string
}

export interface Message {
  id: string
  user_id: string
  channel: 'gmail' | 'slack'
  external_id: string
  thread_id: string | null
  sender_email: string | null
  sender_name: string | null
  subject: string | null
  body_text: string | null
  body_html: string | null
  classification: 'ignore' | 'reply' | 'escalate' | 'pending'
  status: 'unread' | 'read' | 'replied' | 'archived'
  agent_action: string | null
  draft_reply: string | null
  auto_sent: boolean
  created_at: string
  processed_at: string | null
}

export interface Task {
  id: string
  user_id: string
  title: string
  description: string | null
  source: 'email' | 'slack' | 'manual'
  source_id: string | null
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'pending' | 'in_progress' | 'completed' | 'dropped'
  due_date: string | null
  estimated_hours: number | null
  agent_output: string | null
  requires_approval: boolean
  approved_at: string | null
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface Assignment {
  id: string
  user_id: string
  title: string
  course_name: string | null
  description: string | null
  rubric: Record<string, any> | null
  deadline: string
  status: 'pending' | 'planning' | 'drafting' | 'review' | 'submitted'
  execution_plan: Record<string, any> | null
  outline: string | null
  sections: Array<{ title: string; content: string; order: number }>
  submission_url: string | null
  submitted_at: string | null
  created_at: string
  updated_at: string
}

export interface CalendarEvent {
  id: string
  user_id: string
  external_id: string
  title: string
  description: string | null
  start_time: string
  end_time: string
  location: string | null
  attendees: Array<{ email: string; name?: string }>
  status: 'pending' | 'accepted' | 'declined' | 'tentative' | 'needs_action'
  agent_decision: 'accept' | 'reject' | 'reschedule' | null
  decision_reason: string | null
  is_focus_block: boolean
  created_at: string
  updated_at: string
}

export interface AgentAction {
  id: string
  user_id: string
  agent_name: string
  action_type: string
  resource_type: string | null
  resource_id: string | null
  input_data: Record<string, any> | null
  output_data: Record<string, any> | null
  explanation: string
  status: 'completed' | 'pending_approval' | 'rejected' | 'error' | 'needs_user' | 'running' | 'queued' | 'blocked'
  created_at: string
  correlation_id?: string | null
  overridden?: boolean
  override_reason?: string | null
  risk_level?: 'safe' | 'sensitive' | 'forbidden' | null
  risk_reason_code?: 'FINANCIAL' | 'LEGAL' | 'HR' | 'REPUTATION' | 'MEDICAL' | 'EXPLICIT' | 'UNCLEAR_INTENT' | 'OTHER' | null
  confidence_score?: number | null
  confidence_reason?: string | null
  undo_possible?: boolean
  user_visible_summary?: string | null
  user_visible_why?: string | null
  dedupe_key?: string | null
}

export interface DailyPlan {
  id: string
  user_id: string
  plan_date: string
  tasks: Array<{ id: string; title?: string; priority: string; estimated_hours?: number }>
  focus_blocks: Array<{ start: string; end: string; description?: string }>
  meetings: Array<{ id: string; title?: string; time: string }>
  dropped_items: Array<{ type: string; id?: string; title: string; reason: string }>
  status: 'draft' | 'active' | 'completed'
  created_at: string
  updated_at: string
}

export interface Permission {
  id: string
  user_id: string
  action_type: string
  permission_level: 'auto' | 'approval' | 'forbidden'
  conditions: Record<string, any>
  created_at: string
  updated_at: string
}
