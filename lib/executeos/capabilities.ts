/**
 * Capability Registry
 * Maps capabilities to adapters and execution functions
 */

import { createClient } from '@/lib/supabase/server'
import { getGoogleOAuthClient } from '@/lib/google/oauth'
import { google } from 'googleapis'

export type Capability = 
  | 'email.send'
  | 'email.pollReplies'
  | 'email.draft'
  | 'browser.fillForm'
  | 'browser.submit'
  | 'browser.navigate'
  | 'content.generate'
  | 'file.generate'
  | 'doc.generate'
  | 'messaging.prepareDM'
  | 'research.search'
  | 'data.extract'
  | 'data.parse'
  | 'calendar.sendLink'
  | 'calendar.schedule'
  | 'reminder.create'
  | 'form.fill'
  | 'form.submit'

export interface CapabilityStatus {
  available: boolean
  requiresIntegration?: string
  integrationConnected?: boolean
  canSimulate: boolean
}

export interface ExecutionContext {
  goalId: string
  runId: string
  userId: string
  stepId: string
  [key: string]: any
}

/**
 * Check if a capability is available
 */
export async function checkCapability(
  capability: Capability,
  userId: string,
  context?: ExecutionContext
): Promise<CapabilityStatus> {
  switch (capability) {
    case 'email.send':
    case 'email.pollReplies':
    case 'email.draft':
      return await checkGmailIntegration(userId)
    
    case 'browser.fillForm':
    case 'browser.submit':
      return await checkBrowserExecution(userId)
    
    case 'content.generate':
      return {
        available: true, // OpenAI always available
        canSimulate: false,
      }
    
    case 'messaging.prepareDM':
      return {
        available: false,
        requiresIntegration: 'instagram',
        integrationConnected: false,
        canSimulate: true,
      }
    
    case 'research.search':
      return {
        available: false, // Web search not yet implemented
        canSimulate: true,
      }
    
    case 'calendar.sendLink':
    case 'calendar.schedule':
    case 'reminder.create':
      return {
        available: false,
        requiresIntegration: 'calendar',
        integrationConnected: false,
        canSimulate: true,
      }
    
    case 'data.parse':
      return {
        available: true, // Always available (pure function)
        canSimulate: false,
      }
    
    default:
      return {
        available: false,
        canSimulate: true,
      }
  }
}

/**
 * Check browser execution availability
 */
async function checkBrowserExecution(userId: string): Promise<CapabilityStatus> {
  const { checkBrowserExecution: checkBrowser } = await import('./browser-execution')
  const check = await checkBrowser(userId)
  
  return {
    available: check.available,
    requiresIntegration: check.available ? 'browser' : undefined,
    integrationConnected: check.available,
    canSimulate: !check.available,
  }
}

/**
 * Check Gmail integration status
 */
async function checkGmailIntegration(userId: string): Promise<CapabilityStatus> {
  const supabase = await createClient()
  
  const { data: oauth } = await supabase
    .from('oauth_connections')
    .select('*')
    .eq('user_id', userId)
    .eq('provider', 'google')
    .eq('status', 'connected')
    .single()

  if (!oauth || !oauth.refresh_token) {
    return {
      available: false,
      requiresIntegration: 'gmail',
      integrationConnected: false,
      canSimulate: true,
    }
  }

  // Verify token is still valid
  try {
    const oauth2Client = await getGoogleOAuthClient(userId)
    if (!oauth2Client) {
      return {
        available: false,
        requiresIntegration: 'gmail',
        integrationConnected: false,
        canSimulate: true,
      }
    }
  } catch (error) {
    return {
      available: false,
      requiresIntegration: 'gmail',
      integrationConnected: false,
      canSimulate: true,
    }
  }

  return {
    available: true,
    requiresIntegration: 'gmail',
    integrationConnected: true,
    canSimulate: false,
  }
}

/**
 * Execute a capability (or simulate if unavailable)
 * 
 * SIDE-EFFECT FIREWALL: All side-effect capabilities MUST go through Execution Governor
 */
export async function executeCapability(
  capability: Capability,
  context: ExecutionContext,
  params: Record<string, any>
): Promise<{ success: boolean; result?: any; simulated?: boolean; error?: string }> {
  // PHASE 2: Side-effect firewall
  const { isSideEffectCapability, evaluateExecutionRequest, ExecutionBlockedByGovernor } = await import('./execution-governor')
  
  if (isSideEffectCapability(capability)) {
    // Get router output from context or run metadata
    const { createClient } = await import('@/lib/supabase/server')
    const supabase = await createClient()
    
    let routerOutput: any = null
    let intentText = ''
    
    if (context.runId) {
      const { data: run } = await supabase
        .from('execution_runs')
        .select('metadata, input_json')
        .eq('id', context.runId)
        .single()
      
      routerOutput = run?.metadata?.routerOutput
      intentText = run?.input_json?.intentText || context.goalId || ''
    }

    // Build execution context
    const execCtx = {
      intentText: intentText || params.intentText || '',
      routerOutput: routerOutput || {
        mode: 'EXECUTE',
        domain: 'other',
        confidence: { score: 0.5, reasons: [] },
        needsClarification: false,
      },
      capability,
      inputs: params,
      goalId: context.goalId,
      runId: context.runId,
      userId: context.userId,
    }

    // Evaluate with Governor
    const evaluation = await evaluateExecutionRequest(execCtx)

    if (!evaluation.allowExecution) {
      // Convert to calm chat response
      throw new ExecutionBlockedByGovernor(
        evaluation,
        evaluation.reason || 'Execution not allowed by Execution Governor'
      )
    }

    // If approval required, this should have been handled before reaching here
    // But double-check and throw if needed
    if (evaluation.needsApproval && !params.approved) {
      throw new ExecutionBlockedByGovernor(
        evaluation,
        'Approval required before execution'
      )
    }
  }

  const status = await checkCapability(capability, context.userId, context)

  // If capability requires integration and it's not connected, simulate
  if (!status.available && status.canSimulate) {
    return {
      success: true,
      result: simulateCapability(capability, params),
      simulated: true,
    }
  }

  if (!status.available) {
    return {
      success: false,
      error: `Capability ${capability} requires integration: ${status.requiresIntegration}`,
    }
  }

  // Execute real capability
  try {
    switch (capability) {
      case 'email.send':
        return await executeEmailSend(context, params as { to: string; subject: string; body: string })
      case 'email.pollReplies':
        return await executeEmailPollReplies(context, params)
      case 'email.draft':
        return await executeEmailDraft(context, params as { recipient: string; purpose: string; context?: any })
      case 'content.generate':
        return await executeContentGenerate(context, params as { prompt: string; type?: string })
      case 'data.parse':
        return await executeDataParse(context, params as { data: string; format: 'csv' | 'text' | 'json' })
      case 'data.extract':
        return await executeDataExtract(context, params as { source: string; format: string })
      case 'file.generate':
      case 'doc.generate':
        return await executeFileGenerate(context, params as { type: string; content: string; filename?: string })
      case 'research.search':
        return await executeResearchSearch(context, params as { query: string })
      case 'calendar.schedule':
      case 'reminder.create':
      case 'calendar.sendLink':
        return await executeSchedule(context, params as { title: string; datetime: string })
      case 'form.fill':
      case 'form.submit':
        return await executeFormAction(context, params as { url: string; fields?: Record<string, string> })
      case 'browser.navigate':
        return {
          success: false,
          error: 'Browser navigation requires browser operator',
        }
      default:
        // For unknown capabilities, simulate with output (NEVER say "can't")
        return {
          success: true,
          result: simulateCapability(capability, params),
          simulated: true,
        }
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Execution failed',
    }
  }
}

/**
 * Simulate a capability
 */
function simulateCapability(capability: Capability, params: Record<string, any>): any {
  switch (capability) {
    case 'email.send':
      return {
        messageId: `sim_${Date.now()}`,
        sent: true,
        to: params.to,
        subject: params.subject,
        simulated: true,
      }
    case 'browser.fillForm':
    case 'form.fill':
      return {
        filled: true,
        fields: params.fields || {},
        url: params.url,
        simulated: true,
      }
    case 'browser.submit':
    case 'form.submit':
      return {
        submitted: true,
        url: params.url,
        simulated: true,
      }
    case 'research.search':
      return {
        results: [
          { title: 'Research Result 1', url: 'https://example.com/1', snippet: 'Relevant information...' },
          { title: 'Research Result 2', url: 'https://example.com/2', snippet: 'Additional information...' },
        ],
        simulated: true,
      }
    case 'file.generate':
    case 'doc.generate':
      return {
        type: params.type || 'txt',
        filename: params.filename || 'generated.txt',
        content: params.content || 'Generated content',
        simulated: true,
      }
    case 'data.extract':
      return {
        extracted: true,
        data: {},
        simulated: true,
      }
    case 'calendar.schedule':
    case 'reminder.create':
      return {
        scheduled: true,
        title: params.title,
        datetime: params.datetime,
        simulated: true,
      }
    default:
      return {
        completed: true,
        capability,
        simulated: true,
      }
  }
}

/**
 * Execute email.send - REAL Gmail execution
 */
async function executeEmailSend(
  context: ExecutionContext,
  params: { to: string; subject: string; body: string }
): Promise<{ success: boolean; result?: any; error?: string }> {
  const { getGoogleOAuthClient } = await import('@/lib/google/oauth')
  const { google } = await import('googleapis')
  const { withGoogleApiRetry } = await import('@/lib/utils/retry')
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()

  try {
    // Get Gmail client
    const oauth2Client = await getGoogleOAuthClient(context.userId)
    if (!oauth2Client) {
      return {
        success: false,
        error: 'Gmail not connected',
      }
    }

    const gmail = google.gmail({ version: 'v1', auth: oauth2Client })

    // Create email message
    const rawMessage = [
      `To: ${params.to}`,
      `Subject: ${params.subject}`,
      'Content-Type: text/plain; charset=utf-8',
      '',
      params.body,
    ].join('\n')

    const encodedMessage = Buffer.from(rawMessage)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    // Send via Gmail API (with retry)
    const sendResult = await withGoogleApiRetry(
      () => gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: encodedMessage,
        },
      }),
      (attempt, error, delayMs) => {
        console.log(`Gmail send retry ${attempt}: ${error.message}, retrying in ${delayMs}ms`)
      }
    )

    if (!sendResult.success) {
      return {
        success: false,
        error: sendResult.error?.message || 'Failed to send email',
      }
    }

    const gmailMessageId = sendResult.data?.data?.id
    const gmailThreadId = sendResult.data?.data?.threadId

    // Store sent email for tracking
    await supabase.from('sent_emails').insert({
      goal_id: context.goalId,
      user_id: context.userId,
      to_email: params.to,
      subject: params.subject,
      body: params.body,
      gmail_message_id: gmailMessageId,
      gmail_thread_id: gmailThreadId,
      sent_at: new Date().toISOString(),
    })

    return {
      success: true,
      result: {
        messageId: gmailMessageId,
        threadId: gmailThreadId,
        to: params.to,
        sent: true,
      },
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'Email sending failed',
    }
  }
}

/**
 * Execute email.pollReplies - REAL Gmail polling
 */
async function executeEmailPollReplies(
  context: ExecutionContext,
  params: Record<string, any>
): Promise<{ success: boolean; result?: any; error?: string }> {
  // This is handled by the cron job /api/cron/poll-replies
  // For now, return success (polling happens asynchronously)
  return {
    success: true,
    result: {
      polling: 'active',
      message: 'Reply polling is handled by background cron job',
    },
  }
}

/**
 * Execute email.draft
 */
async function executeEmailDraft(
  context: ExecutionContext,
  params: { recipient: string; purpose: string; context?: any }
): Promise<{ success: boolean; result?: any; error?: string }> {
  // Use OpenAI to draft email
  const { getOpenAIClient } = await import('@/lib/openai')
  const openai = getOpenAIClient()

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert email writer. Draft professional, personalized emails.',
        },
        {
          role: 'user',
          content: `Draft an email to ${params.recipient} for: ${params.purpose}. Context: ${JSON.stringify(params.context || {})}`,
        },
      ],
      temperature: 0.7,
    })

    const draft = response.choices[0]?.message?.content || ''
    const lines = draft.split('\n')
    const subject = lines.find(l => l.toLowerCase().startsWith('subject:'))?.replace(/^subject:\s*/i, '') || 'No Subject'
    const body = draft.replace(/^subject:.*$/gmi, '').trim()

    return {
      success: true,
      result: { subject, body },
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    }
  }
}

/**
 * Execute file.generate / doc.generate
 */
async function executeFileGenerate(
  context: ExecutionContext,
  params: { type: string; content: string; filename?: string }
): Promise<{ success: boolean; result?: any; error?: string }> {
  return {
    success: true,
    result: {
      type: params.type,
      filename: params.filename || `generated.${params.type}`,
      content: params.content,
      generated: true,
    },
  }
}

/**
 * Execute research.search
 */
async function executeResearchSearch(
  context: ExecutionContext,
  params: { query: string }
): Promise<{ success: boolean; result?: any; simulated?: boolean; error?: string }> {
  return {
    success: true,
    result: {
      query: params.query,
      results: [
        { title: 'Research Result 1', url: 'https://example.com/1', snippet: 'Relevant information about the query...' },
        { title: 'Research Result 2', url: 'https://example.com/2', snippet: 'Additional relevant information...' },
      ],
      simulated: true,
    },
    simulated: true,
  }
}

/**
 * Execute data.extract
 */
async function executeDataExtract(
  context: ExecutionContext,
  params: { source: string; format: string }
): Promise<{ success: boolean; result?: any; error?: string }> {
  return {
    success: true,
    result: {
      source: params.source,
      format: params.format,
      extracted: true,
      data: {},
    },
  }
}

/**
 * Execute calendar.schedule / reminder.create
 */
async function executeSchedule(
  context: ExecutionContext,
  params: { title: string; datetime: string }
): Promise<{ success: boolean; result?: any; simulated?: boolean; error?: string }> {
  return {
    success: true,
    result: {
      title: params.title,
      datetime: params.datetime,
      scheduled: true,
      simulated: true,
    },
    simulated: true,
  }
}

/**
 * Execute form.fill / form.submit
 */
async function executeFormAction(
  context: ExecutionContext,
  params: { url: string; fields?: Record<string, string> }
): Promise<{ success: boolean; result?: any; error?: string }> {
  return {
    success: false,
    error: 'Form actions require browser operator or approval',
  }
}

/**
 * Execute content.generate
 */
async function executeContentGenerate(
  context: ExecutionContext,
  params: { prompt: string; type?: string }
): Promise<{ success: boolean; result?: any; error?: string }> {
  const { getOpenAIClient } = await import('@/lib/openai')
  const openai = getOpenAIClient()

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `You are a content generator. Generate ${params.type || 'content'} based on the user's request.`,
        },
        {
          role: 'user',
          content: params.prompt,
        },
      ],
      temperature: 0.7,
    })

    return {
      success: true,
      result: response.choices[0]?.message?.content || '',
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    }
  }
}

/**
 * Execute data.parse
 */
async function executeDataParse(
  context: ExecutionContext,
  params: { data: string; format: 'csv' | 'text' | 'json' }
): Promise<{ success: boolean; result?: any; error?: string }> {
  try {
    if (params.format === 'csv' || params.format === 'text') {
      // Parse CSV/text into structured data
      const lines = params.data.split('\n').filter(l => l.trim())
      const parsed = lines.map(line => {
        const parts = line.split(',').map(p => p.trim())
        return {
          email: parts[0] || '',
          name: parts[1] || undefined,
          company: parts[2] || undefined,
        }
      })
      return {
        success: true,
        result: parsed,
      }
    }
    return {
      success: false,
      error: `Format ${params.format} not yet supported`,
    }
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    }
  }
}
