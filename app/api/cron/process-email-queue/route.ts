export const dynamic = 'force-dynamic'
/**
 * Process Email Queue Cron Job
 * 
 * Processes pending emails from email_queue table
 * Sends via Gmail API or SMTP service
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function GET(request: NextRequest) {
  // Verify cron secret
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createClient()

  try {
    // Get pending emails (limit 50 per run)
    const { data: emails, error } = await supabase
      .from('email_queue')
      .select('*')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(50)

    if (error) {
      throw error
    }

    if (!emails || emails.length === 0) {
      return NextResponse.json({ processed: 0, message: 'No pending emails' })
    }

    let processed = 0
    let failed = 0

    for (const email of emails) {
      try {
        // Try to send via Gmail API
        const oauth2Client = await getGoogleOAuthClient(email.user_id)
        if (oauth2Client) {
          const gmail = google.gmail({ version: 'v1', auth: oauth2Client })
          
          const rawMessage = [
            `To: ${email.to_email}`,
            `Subject: ${email.subject}`,
            'Content-Type: text/html; charset=utf-8',
            '',
            email.body,
          ].join('\n')
          
          const encodedMessage = Buffer.from(rawMessage)
            .toString('base64')
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '')
          
          await gmail.users.messages.send({
            userId: 'me',
            requestBody: { raw: encodedMessage },
          })

          // Mark as sent
          await supabase
            .from('email_queue')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString(),
            })
            .eq('id', email.id)

          processed++
        } else {
          // No Gmail connection, mark as failed (or implement SMTP fallback)
          await supabase
            .from('email_queue')
            .update({
              status: 'failed',
              error_message: 'Gmail not connected',
              retry_count: email.retry_count + 1,
            })
            .eq('id', email.id)

          failed++
        }
      } catch (error: any) {
        // Mark as failed and increment retry count
        const retryCount = email.retry_count + 1
        await supabase
          .from('email_queue')
          .update({
            status: retryCount >= email.max_retries ? 'failed' : 'pending',
            error_message: error.message || 'Failed to send',
            retry_count: retryCount,
            updated_at: new Date().toISOString(),
          })
          .eq('id', email.id)

        failed++
      }
    }

    return NextResponse.json({
      processed,
      failed,
      total: emails.length,
    })
  } catch (error: any) {
    console.error('Email queue processing error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to process email queue' },
      { status: 500 }
    )
  }
}
