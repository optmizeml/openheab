/**
 * Phone Call Capability - Complete Implementation
 * 
 * PHASE 1A: Full phone calling with TTS, DTMF, voicemail detection, recording, summarization
 */

import { z } from 'zod'
import { defineCapability, CapabilityExecutionContext, ActionPreview, CanExecuteResult, AuditEntry } from '../../capability-registry'
import { createClient } from '@/lib/supabase/server'
import { emitEvent } from '../../engine'

export const phoneCallComplete = defineCapability({
  id: 'phone.call',
  description: 'Make a phone call via Twilio Voice with TTS, DTMF, and voicemail detection',
  inputSchema: z.object({
    to: z.string(), // Phone number (E.164 format)
    from: z.string().optional(), // Phone number to call from (defaults to Twilio number)
    script: z.string(), // Text-to-speech script
    gatherDtmf: z.boolean().optional(), // Collect DTMF input
    dtmfMaxDigits: z.number().optional().default(10), // Max DTMF digits
    dtmfTimeout: z.number().optional().default(10), // DTMF timeout in seconds
    detectVoicemail: z.boolean().optional().default(true), // Detect voicemail
    record: z.boolean().optional().default(false), // Record the call
    maxDuration: z.number().optional().default(300), // Max call duration in seconds
    disposition: z.enum(['auto', 'manual']).optional().default('auto'), // Auto or manual disposition
  }),
  outputSchema: z.object({
    callId: z.string(), // Call log ID
    callSid: z.string(), // Twilio Call SID
    status: z.string(),
    duration: z.number().optional(),
    recordingUrl: z.string().optional(),
    dtmfInput: z.string().optional(),
    voicemailDetected: z.boolean().optional(),
    disposition: z.string().optional(),
    summary: z.string().optional(),
    proofBundle: z.object({
      callSid: z.string(),
      recordingUrl: z.string().optional(),
      timestamps: z.object({
        started: z.string(),
        answered: z.string().optional(),
        ended: z.string().optional(),
      }),
      duration: z.number().optional(),
    }),
  }),
  riskLevel: 'high',
  requires: [{
    provider: 'twilio',
    scopes: [],
  }],
  
  async canExecute(context, input): Promise<CanExecuteResult> {
    // Check if Twilio is configured
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
      return {
        allowed: false,
        reason: 'Twilio not configured. Please add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER to environment variables.',
        requiresIntegration: 'twilio',
        integrationConnected: false,
      }
    }

    return { allowed: true }
  },

  async preview(context, input): Promise<ActionPreview> {
    return {
      title: `Call ${input.to}`,
      description: `Script: ${input.script.substring(0, 100)}${input.script.length > 100 ? '...' : ''}`,
      recipient: input.to,
      content: input.script,
      riskLevel: 'high',
      actionType: 'phone',
      editable: true,
    }
  },

  async execute(context, input) {
    const supabase = await createClient()
    
    // Twilio SDK
    let Twilio: any
    try {
      const twilioModule = await import('twilio')
      Twilio = twilioModule.default || twilioModule
    } catch (error: any) {
      throw new Error(`Twilio SDK not installed. Install with: npm install twilio. Error: ${error.message}`)
    }
    
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN || !process.env.TWILIO_PHONE_NUMBER) {
      throw new Error('Twilio not configured')
    }

    const client = Twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    )

    // Generate TwiML URL with call parameters
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || process.env.VERCEL_URL || 'http://localhost:3000'
    const twimlUrl = `${baseUrl}/api/voice/twiml?` + new URLSearchParams({
      script: input.script,
      gatherDtmf: input.gatherDtmf ? 'true' : 'false',
      dtmfMaxDigits: String(input.dtmfMaxDigits || 10),
      dtmfTimeout: String(input.dtmfTimeout || 10),
      detectVoicemail: input.detectVoicemail ? 'true' : 'false',
      record: input.record ? 'true' : 'false',
      goalId: context.goalId,
      runId: context.runId,
      stepId: context.stepId,
    })

    // Create call via Twilio
    const call = await client.calls.create({
      to: input.to,
      from: input.from || process.env.TWILIO_PHONE_NUMBER,
      url: twimlUrl,
      method: 'GET',
      record: input.record,
      recordingStatusCallback: input.record ? `${baseUrl}/api/voice/recording-callback` : undefined,
      statusCallback: `${baseUrl}/api/voice/status-callback`,
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed'],
      maxDuration: input.maxDuration || 300,
    })

    // Create call log entry
    const { data: callLog, error: logError } = await supabase
      .from('call_logs')
      .insert({
        user_id: context.userId,
        goal_id: context.goalId,
        run_id: context.runId,
        step_id: context.stepId,
        phone_number: input.to,
        call_sid: call.sid,
        status: 'initiated',
        from_number: input.from || process.env.TWILIO_PHONE_NUMBER,
        twiml_url: twimlUrl,
        tts_script: input.script,
        started_at: new Date().toISOString(),
        proof_bundle: {
          callSid: call.sid,
          timestamps: {
            started: new Date().toISOString(),
          },
        },
      })
      .select()
      .single()

    if (logError) {
      throw new Error(`Failed to create call log: ${logError.message}`)
    }

    await emitEvent(context.runId, context.goalId, {
      kind: 'plan_step_completed',
      message: `Calling ${input.to}`,
      data: { 
        stepId: context.stepId, 
        callId: callLog.id,
        callSid: call.sid,
      },
    })

    return {
      callId: callLog.id,
      callSid: call.sid,
      status: call.status,
      proofBundle: {
        callSid: call.sid,
        timestamps: {
          started: new Date().toISOString(),
        },
      },
    }
  },

  idempotencyKey(context, input) {
    // Prevent calling same number within 1 hour
    return `phone_call_${input.to}_${Date.now() - (Date.now() % (60 * 60 * 1000))}`
  },

  dedupeWindow: 60 * 60 * 1000, // 1 hour

  async audit(context, input, output, error): Promise<AuditEntry> {
    return {
      capabilityId: 'phone.call',
      actionType: error ? 'capability_failed' : 'capability_executed',
      params: {
        to: input.to,
        scriptLength: input.script.length,
        record: input.record || false,
        gatherDtmf: input.gatherDtmf || false,
      },
      result: output,
      error,
      riskLevel: 'high',
    }
  },
})
