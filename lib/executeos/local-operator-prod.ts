/**
 * PHASE 2: Production-Grade Local Operator
 * 
 * Enhanced local operator with:
 * - QR/code pairing flow
 * - Secure session channel
 * - Robust selectors (role/text/css + fallback)
 * - Enhanced CAPTCHA/2FA detection with "Take Over" + resume
 * - Step replay + idempotency + "already done" detection
 * - Proof pack: screenshot + DOM snapshot hash each step
 * - Clear UI indicators and logs
 */

import { createClient } from '@/lib/supabase/server'
import { v4 as uuidv4 } from 'uuid'
import crypto from 'crypto'

export interface PairingCode {
  code: string
  qrCode: string // QR code data URL
  expiresAt: string
  userId?: string
}

export interface RobustSelector {
  strategies: Array<{
    type: 'role' | 'text' | 'css' | 'xpath' | 'aria-label' | 'data-testid'
    value: string
    priority: number
  }>
  fallback: boolean
}

export interface StepReplay {
  stepId: string
  idempotencyKey: string
  action: any
  proof: any
  timestamp: string
  alreadyDone: boolean
}

export interface ProofPack {
  actionId: string
  timestamp: string
  url: string
  title: string
  idempotencyKey: string
  screenshot: string // base64
  screenshotHash: string // SHA-256 hash
  domSnapshot: string // Full DOM
  domHash: string // SHA-256 hash
  domSnapshotPreview: string // First 1000 chars
  resultUrl?: string
  resultTitle?: string
  alreadyDone?: boolean
  captchaDetected?: boolean
  approvalRequired?: boolean
}

/**
 * Generate pairing code with QR code
 */
export async function generatePairingCode(userId: string): Promise<PairingCode> {
  const code = generateRandomCode(6) // 6-digit code
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000) // 10 minutes
  
  // Generate QR code data URL (would use a QR code library in production)
  const qrData = JSON.stringify({ userId, code, expiresAt: expiresAt.toISOString() })
  const qrCode = await generateQRCode(qrData)
  
  // Store pairing code
  const supabase = await createClient()
  await supabase.from('local_operator_pairing_codes').insert({
    user_id: userId,
    code,
    expires_at: expiresAt.toISOString(),
    created_at: new Date().toISOString(),
  })
  
  return {
    code,
    qrCode,
    expiresAt: expiresAt.toISOString(),
    userId,
  }
}

/**
 * Verify pairing code
 */
export async function verifyPairingCode(code: string, deviceId: string): Promise<{
  success: boolean
  userId?: string
  sessionId?: string
  error?: string
}> {
  const supabase = await createClient()
  
  // Find pairing code
  const { data: pairingCode, error: codeError } = await supabase
    .from('local_operator_pairing_codes')
    .select('*')
    .eq('code', code)
    .gt('expires_at', new Date().toISOString())
    .single()
  
  if (codeError || !pairingCode) {
    return { success: false, error: 'Invalid or expired pairing code' }
  }
  
  // Create session
  const sessionId = uuidv4()
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
  
  const { error: sessionError } = await supabase
    .from('local_operator_sessions')
    .insert({
      user_id: pairingCode.user_id,
      device_id: deviceId,
      session_id: sessionId,
      expires_at: expiresAt.toISOString(),
      created_at: new Date().toISOString(),
    })
  
  if (sessionError) {
    return { success: false, error: 'Failed to create session' }
  }
  
  // Mark pairing code as used
  await supabase
    .from('local_operator_pairing_codes')
    .update({ used_at: new Date().toISOString() })
    .eq('id', pairingCode.id)
  
  return {
    success: true,
    userId: pairingCode.user_id,
    sessionId,
  }
}

/**
 * Generate robust selector strategies
 */
export function generateRobustSelectors(
  description: string,
  elementType?: string
): RobustSelector {
  const strategies: RobustSelector['strategies'] = []
  
  // Strategy 1: data-testid (highest priority)
  if (description.includes('test-id') || description.includes('testid')) {
    const testId = extractTestId(description)
    if (testId) {
      strategies.push({
        type: 'data-testid',
        value: testId,
        priority: 1,
      })
    }
  }
  
  // Strategy 2: aria-label
  if (description.includes('label') || description.includes('aria')) {
    const ariaLabel = extractAriaLabel(description)
    if (ariaLabel) {
      strategies.push({
        type: 'aria-label',
        value: ariaLabel,
        priority: 2,
      })
    }
  }
  
  // Strategy 3: role-based (for buttons, links, inputs)
  if (elementType) {
    const role = mapElementTypeToRole(elementType)
    if (role) {
      strategies.push({
        type: 'role',
        value: role,
        priority: 3,
      })
    }
  }
  
  // Strategy 4: text content
  if (description.length < 50) {
    strategies.push({
      type: 'text',
      value: description,
      priority: 4,
    })
  }
  
  // Strategy 5: CSS selector (fallback)
  const cssSelector = generateCSSSelector(description, elementType)
  if (cssSelector) {
    strategies.push({
      type: 'css',
      value: cssSelector,
      priority: 5,
    })
  }
  
  return {
    strategies: strategies.sort((a, b) => a.priority - b.priority),
    fallback: true,
  }
}

/**
 * Check if step already done (idempotency)
 */
export async function checkStepAlreadyDone(
  userId: string,
  idempotencyKey: string
): Promise<{
  alreadyDone: boolean
  replay?: StepReplay
}> {
  const supabase = await createClient()
  
  const { data: existingStep } = await supabase
    .from('local_operator_step_replays')
    .select('*')
    .eq('user_id', userId)
    .eq('idempotency_key', idempotencyKey)
    .eq('already_done', true)
    .single()
  
  if (existingStep) {
    return {
      alreadyDone: true,
      replay: {
        stepId: existingStep.step_id,
        idempotencyKey: existingStep.idempotency_key,
        action: existingStep.action_data,
        proof: existingStep.proof_data,
        timestamp: existingStep.created_at,
        alreadyDone: true,
      },
    }
  }
  
  return { alreadyDone: false }
}

/**
 * Record step replay
 */
export async function recordStepReplay(
  userId: string,
  stepId: string,
  idempotencyKey: string,
  action: any,
  proof: ProofPack,
  alreadyDone: boolean = false
): Promise<void> {
  const supabase = await createClient()
  
  await supabase.from('local_operator_step_replays').insert({
    user_id: userId,
    step_id: stepId,
    idempotency_key: idempotencyKey,
    action_data: action,
    proof_data: proof,
    already_done: alreadyDone,
    created_at: new Date().toISOString(),
  })
}

/**
 * Generate proof pack with screenshot and DOM hash
 */
export async function generateProofPack(
  actionId: string,
  idempotencyKey: string,
  url: string,
  title: string,
  screenshot?: string,
  domSnapshot?: string,
  resultUrl?: string,
  resultTitle?: string,
  alreadyDone?: boolean,
  captchaDetected?: boolean,
  approvalRequired?: boolean
): Promise<ProofPack> {
  const timestamp = new Date().toISOString()
  
  // Generate hashes
  const screenshotHash = screenshot ? await hashContent(screenshot) : ''
  const domHash = domSnapshot ? await hashContent(domSnapshot) : ''
  
  return {
    actionId,
    timestamp,
    url,
    title,
    idempotencyKey,
    screenshot: screenshot || '',
    screenshotHash,
    domSnapshot: domSnapshot || '',
    domHash,
    domSnapshotPreview: domSnapshot ? domSnapshot.substring(0, 1000) : '',
    resultUrl,
    resultTitle,
    alreadyDone,
    captchaDetected,
    approvalRequired,
  }
}

/**
 * Hash content using SHA-256
 */
async function hashContent(content: string): Promise<string> {
  return crypto.createHash('sha256').update(content).digest('hex')
}

/**
 * Generate random pairing code
 */
function generateRandomCode(length: number): string {
  const chars = '0123456789'
  let code = ''
  for (let i = 0; i < length; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return code
}

/**
 * Generate QR code (placeholder - would use qrcode library)
 */
async function generateQRCode(data: string): Promise<string> {
  // In production, would use a QR code library like 'qrcode'
  // For now, return placeholder
  return `data:image/png;base64,placeholder_qr_code_for_${data.substring(0, 20)}`
}

/**
 * Extract test ID from description
 */
function extractTestId(description: string): string | null {
  const match = description.match(/test[_-]?id[:\s]+([\w-]+)/i)
  return match ? match[1] : null
}

/**
 * Extract aria-label from description
 */
function extractAriaLabel(description: string): string | null {
  const match = description.match(/aria[_-]?label[:\s]+"([^"]+)"/i)
  return match ? match[1] : null
}

/**
 * Map element type to role
 */
function mapElementTypeToRole(elementType: string): string | null {
  const mapping: Record<string, string> = {
    button: 'button',
    link: 'link',
    input: 'textbox',
    textarea: 'textbox',
    select: 'combobox',
    checkbox: 'checkbox',
    radio: 'radio',
  }
  return mapping[elementType.toLowerCase()] || null
}

/**
 * Generate CSS selector from description
 */
function generateCSSSelector(description: string, elementType?: string): string | null {
  // Simple CSS selector generation
  // In production, would use more sophisticated logic
  if (elementType) {
    return `${elementType.toLowerCase()}[aria-label*="${description.substring(0, 20)}"]`
  }
  return null
}

/**
 * Enhanced CAPTCHA/2FA detection
 */
export interface Captcha2FADetection {
  detected: boolean
  type: 'captcha' | '2fa' | 'none'
  message: string
  element?: string
  requiresTakeOver: boolean
}

export function detectCaptchaOr2FA(domSnapshot: string): Captcha2FADetection {
  const lowerDom = domSnapshot.toLowerCase()
  
  // CAPTCHA detection patterns
  const captchaPatterns = [
    /recaptcha/i,
    /hcaptcha/i,
    /captcha/i,
    /g-recaptcha/i,
    /data-sitekey/i,
    /iframe[^>]*recaptcha/i,
  ]
  
  for (const pattern of captchaPatterns) {
    if (pattern.test(lowerDom)) {
      return {
        detected: true,
        type: 'captcha',
        message: 'CAPTCHA detected. Please complete it manually, then click "Resume" in ExecuteOS.',
        requiresTakeOver: true,
      }
    }
  }
  
  // 2FA detection patterns
  const twoFactorPatterns = [
    /verification code/i,
    /two.?factor/i,
    /2fa/i,
    /authenticator/i,
    /sms code/i,
    /enter code/i,
    /verification number/i,
  ]
  
  for (const pattern of twoFactorPatterns) {
    if (pattern.test(lowerDom)) {
      return {
        detected: true,
        type: '2fa',
        message: '2FA code required. Please enter your code, then click "Resume" in ExecuteOS.',
        requiresTakeOver: true,
      }
    }
  }
  
  return {
    detected: false,
    type: 'none',
    message: '',
    requiresTakeOver: false,
  }
}

/**
 * Create secure session token
 */
export function createSecureSessionToken(userId: string, deviceId: string): string {
  const payload = {
    userId,
    deviceId,
    timestamp: Date.now(),
  }
  const secret = process.env.LOCAL_OPERATOR_SECRET || 'default-secret-change-in-production'
  const token = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex')
  return `${Buffer.from(JSON.stringify(payload)).toString('base64')}.${token}`
}

/**
 * Verify secure session token
 */
export function verifySecureSessionToken(token: string): {
  valid: boolean
  userId?: string
  deviceId?: string
  error?: string
} {
  try {
    const [payloadBase64, signature] = token.split('.')
    if (!payloadBase64 || !signature) {
      return { valid: false, error: 'Invalid token format' }
    }
    
    const payload = JSON.parse(Buffer.from(payloadBase64, 'base64').toString())
    const secret = process.env.LOCAL_OPERATOR_SECRET || 'default-secret-change-in-production'
    const expectedSignature = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex')
    
    if (signature !== expectedSignature) {
      return { valid: false, error: 'Invalid token signature' }
    }
    
    // Check expiry (24 hours)
    if (Date.now() - payload.timestamp > 24 * 60 * 60 * 1000) {
      return { valid: false, error: 'Token expired' }
    }
    
    return {
      valid: true,
      userId: payload.userId,
      deviceId: payload.deviceId,
    }
  } catch (error: any) {
    return { valid: false, error: error.message }
  }
}
