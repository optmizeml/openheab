/**
 * UNIVERSAL LOGIN ORCHESTRATION — SECTION 3: Login Completion Without Passwords
 * Magic link wait, delegated authenticator usage, password detection -> connect session.
 */

import { createClient } from '@/lib/supabase/server'
import { getDelegatedAuthenticator, handleTotp } from './mfa-automation'
import type { IdentityPresence } from './types'

const LOGIN_COMPLETION_TIMEOUT_SEC = 300
const LOGIN_COMPLETION_SIGNALS = ['logout', 'account', 'settings', 'dashboard', 'avatar']

/**
 * SECTION 3.2: Wait for login completion (magic link / email code).
 * Signals: URL changes away from /login, presence of "Logout" or account avatar, disappearance of password fields.
 */
export async function waitForLoginCompletion(
  browserOperator: any,
  timeoutSec: number = LOGIN_COMPLETION_TIMEOUT_SEC
): Promise<{ completed: boolean; reason?: string }> {
  const startTime = Date.now()
  const timeoutMs = timeoutSec * 1000

  while (Date.now() - startTime < timeoutMs) {
    try {
      const snapshot = await browserOperator.snapshot()
      const url = (snapshot as any)?.url || ''
      const elements = (snapshot as any)?.elements ?? []

      if (!url.includes('/login') && !url.includes('/signin') && !url.includes('/auth')) {
        return { completed: true, reason: 'URL changed away from login' }
      }

      let hasLogout = false
      let hasAccount = false
      let hasPasswordField = false

      for (const el of elements) {
        const text = (el.text || '').toLowerCase()
        const role = el.role || ''
        const label = el.label || ''

        if (text.includes('logout') || text.includes('sign out')) hasLogout = true
        if (text.includes('account') || text.includes('avatar') || text.includes('profile')) hasAccount = true
        if (role === 'textbox' && (label.includes('password') || el.type === 'password')) hasPasswordField = true
      }

      if ((hasLogout || hasAccount) && !hasPasswordField) {
        return { completed: true, reason: 'Login completion signals detected' }
      }

      await new Promise((resolve) => setTimeout(resolve, 2000))
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
  }

  return { completed: false, reason: 'Timeout waiting for login completion' }
}

/**
 * SECTION 3.1: Complete login assist (enter email, click Continue, detect password requirement).
 */
export async function completeLoginAssist(
  browserOperator: any,
  presence: IdentityPresence,
  userHint?: string
): Promise<{ passwordRequired: boolean; needsUser: boolean; reason?: string }> {
  try {
    const snapshot = await browserOperator.snapshot()
    const elements = (snapshot as any)?.elements ?? []

    let emailField: any = null
    let continueButton: any = null
    let passwordField: any = null

    for (const el of elements) {
      const role = el.role || ''
      const label = el.label || ''
      const type = el.type || ''
      const text = el.text || ''

      if ((role === 'textbox' || type === 'email') && (label.includes('email') || label.includes('username'))) {
        emailField = el
      }
      if (role === 'button' && (text.toLowerCase().includes('continue') || text.toLowerCase().includes('next'))) {
        continueButton = el
      }
      if (type === 'password' || label.includes('password')) {
        passwordField = el
      }
    }

    if (emailField && userHint) {
      await browserOperator.fill(emailField.ref, userHint)
      await new Promise((resolve) => setTimeout(resolve, 500))
    }

    if (continueButton) {
      await browserOperator.click(continueButton.ref)
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }

    if (passwordField) {
      return {
        passwordRequired: true,
        needsUser: true,
        reason: 'Password field detected; requires user connect session',
      }
    }

    const completion = await waitForLoginCompletion(browserOperator, 60)
    if (completion.completed) {
      return { passwordRequired: false, needsUser: false }
    }

    return { passwordRequired: false, needsUser: true, reason: 'Login completion timeout' }
  } catch (e) {
    return { passwordRequired: false, needsUser: true, reason: (e as Error).message }
  }
}

/**
 * SECTION 3.3: Use delegated authenticator for MFA if available (TOTP within one-chain window).
 */
export async function useDelegatedAuthenticatorForMfa(
  presence: IdentityPresence,
  challengeType: 'totp' | 'push_approval'
): Promise<{ success: boolean; requiresUserInput: boolean }> {
  const supabase = await createClient()
  const { data: presenceRow } = await supabase
    .from('identity_presences')
    .select('last_challenge_at')
    .eq('id', presence.id)
    .single()

  const lastChallengeAt = (presenceRow as any)?.last_challenge_at
  if (!lastChallengeAt) return { success: false, requiresUserInput: true }

  const auth = await getDelegatedAuthenticator(presence.id, presence.userId, presence.authFamilyKey, challengeType)
  if (!auth) return { success: false, requiresUserInput: true }

  if (challengeType === 'totp') {
    const { browserOperator } = await import('@/lib/executeos/browser-operator')
    const snapshot = await browserOperator.snapshot()
    const codeField = (snapshot as any)?.elements?.find((el: any) => el.type === 'text' && el.label?.includes('code'))
    if (codeField) {
      const { data: row } = await supabase.from('delegated_authenticators').select('*').eq('id', auth.id).single()
      if (row) {
        const ad = { userId: presence.userId, presenceId: presence.id, authFamilyKey: presence.authFamilyKey }
        const { decryptStoredAuthenticator } = await import('./mfa-automation')
        const code = await decryptStoredAuthenticator(row, ad)
        await browserOperator.fill(codeField.ref, code)
        await browserOperator.click((snapshot as any)?.elements?.find((el: any) => el.role === 'button' && el.text?.includes('verify')))
        return { success: true, requiresUserInput: false }
      }
    }
  }

  return { success: false, requiresUserInput: true }
}
