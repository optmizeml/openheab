/**
 * Email Notifications
 * 
 * Send email notifications via Gmail API or SMTP
 */

import { createClient } from '@/lib/supabase/server'

export interface EmailNotificationOptions {
  userId: string
  subject: string
  body: string
  actionUrl?: string
  actionLabel?: string
  to?: string // Override user email
}

/**
 * Send email notification
 */
export async function sendEmail(options: EmailNotificationOptions): Promise<string> {
  const supabase = await createClient()

  // Get user email
  const { data: user } = await supabase
    .from('users')
    .select('email')
    .eq('id', options.userId)
    .single()

  if (!user?.email && !options.to) {
    throw new Error('User email not found')
  }

        const toEmail = options.to || user?.email
        if (!toEmail) {
          throw new Error('User email not found and no override email provided')
        }

  // Try to send via Gmail API if connected
  try {
    const { getGoogleOAuthClient } = await import('@/lib/google/oauth')
    const { google } = await import('googleapis')
    const oauth2Client = await getGoogleOAuthClient(options.userId)
    if (oauth2Client) {
      const gmail = google.gmail({ version: 'v1', auth: oauth2Client })
      
      const rawMessage = [
        `To: ${toEmail}`,
        `Subject: ${options.subject}`,
        'Content-Type: text/html; charset=utf-8',
        '',
        formatEmailWithAction(options.body, options.actionUrl, options.actionLabel),
      ].filter(Boolean).join('\n')
      
      const encodedMessage = Buffer.from(rawMessage)
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
      
      const sendResult = await gmail.users.messages.send({
        userId: 'me',
        requestBody: { raw: encodedMessage },
      })
      
      return sendResult.data?.id || 'unknown'
    }
  } catch (error) {
    console.warn('Failed to send via Gmail API, falling back to queue:', error)
  }

  // Fallback to SMTP (if configured) or log for manual sending
  // For now, we'll use a simple implementation
  // In production, you'd use a service like SendGrid, Resend, or AWS SES
  
  // Store notification for manual sending or queue
  const { data: notification } = await supabase
    .from('email_queue')
    .insert({
      user_id: options.userId,
      to: toEmail,
      subject: options.subject,
      body: formatEmailWithAction(options.body, options.actionUrl, options.actionLabel),
      status: 'pending',
      created_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (!notification) {
    throw new Error('Failed to queue email')
  }

  // TODO: Process email queue via cron job or background worker
  // For now, return the notification ID
  return notification.id
}

/**
 * Format email with action button
 */
function formatEmailWithAction(
  body: string,
  actionUrl?: string,
  actionLabel?: string
): string {
  if (!actionUrl || !actionLabel) {
    return body.replace(/\n/g, '<br>')
  }

  return `${body.replace(/\n/g, '<br>')}

<br><br>
<a href="${actionUrl}" style="background-color: #4F46E5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">${actionLabel}</a>
`
}
