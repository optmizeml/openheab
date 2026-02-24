import { BaseAgent } from './base'
import type { Message } from '@/types/database'

export class InboxAgent extends BaseAgent {
  getName(): string {
    return 'InboxAgent'
  }

  async classifyMessage(message: Message): Promise<'ignore' | 'reply' | 'escalate'> {
    const systemPrompt = `You are an inbox management agent. Classify incoming messages as:
- "ignore": Low priority, spam, or informational messages that don't require action
- "reply": Messages that require a response (questions, requests, follow-ups)
- "escalate": Important messages requiring human attention or decisions

Be decisive. Prioritize execution over planning.`

    const userPrompt = `Classify this message:

From: ${message.sender_name || message.sender_email}
Subject: ${message.subject || '(no subject)'}
Body: ${message.body_text?.substring(0, 1000) || '(no body)'}

Respond with ONLY one word: "ignore", "reply", or "escalate"`

    const classification = (await this.generateResponse(systemPrompt, userPrompt)).trim().toLowerCase() as 'ignore' | 'reply' | 'escalate'

    // Update message classification
    await this.supabase
      .from('messages')
      .update({ classification })
      .eq('id', message.id)

    await this.logAction(
      'message_classified',
      `Classified message as ${classification}`,
      { messageId: message.id, sender: message.sender_email },
      { classification },
      'message',
      message.id
    )

    return classification
  }

  async draftReply(message: Message): Promise<string> {
    const systemPrompt = `You are drafting an email reply on behalf of the user. 
The reply should match the user's tone and communication style exactly.
Keep it concise and actionable.`

    const userPrompt = `Draft a reply to this message:

From: ${message.sender_name || message.sender_email}
Subject: ${message.subject || '(no subject)'}
Body: ${message.body_text || '(no body)'}

Draft a professional, helpful reply. Keep it brief and action-oriented.`

    const draft = await this.generateResponse(systemPrompt, userPrompt)

    // Add footer
    const replyWithFooter = `${draft}\n\n---\nHandled by my Digital Self`

    // Update message with draft
    await this.supabase
      .from('messages')
      .update({ draft_reply: replyWithFooter, status: 'read' })
      .eq('id', message.id)

    await this.logAction(
      'reply_drafted',
      `Drafted reply to message from ${message.sender_email}`,
      { messageId: message.id },
      { draft: replyWithFooter },
      'message',
      message.id
    )

    return replyWithFooter
  }

  async shouldAutoSend(message: Message): Promise<boolean> {
    // Check permissions
    const { data: permission } = await this.supabase
      .from('permissions')
      .select('permission_level')
      .eq('user_id', this.context.userId)
      .eq('action_type', 'email_reply')
      .single()

    if (!permission || permission.permission_level !== 'auto') {
      return false
    }

    // Only auto-send if classification is 'reply' and not escalated
    if (message.classification !== 'reply') {
      return false
    }

    // Check if message contains urgent keywords that should be escalated
    const urgentKeywords = ['urgent', 'asap', 'immediately', 'emergency', 'deadline']
    const content = `${message.subject} ${message.body_text}`.toLowerCase()
    const hasUrgent = urgentKeywords.some(keyword => content.includes(keyword))

    return !hasUrgent
  }
}
