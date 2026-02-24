/**
 * ZERO-TOUCH IDENTITY & ACCESS CONTINUITY — Initialize presence on successful login
 * Called after successful authentication to establish identity presence and device fingerprint.
 */

import { createClient } from '@/lib/supabase/server'
import { getOrCreateIdentityPresence } from './identity-presence'
import { generateDeviceFingerprint, recordTrustedDevice, markFingerprintTrusted } from './device-memory'
import { scheduleRenewalWindow } from './session-renewal'
import { updatePresenceHealth } from './presence-health'

/**
 * Initialize or update identity presence after successful login.
 */
export async function initializePresenceAfterLogin(
  userId: string,
  authFamilyKey: string,
  primaryDomain: string,
  mfaRequired: boolean
): Promise<string> {
  const presence = await getOrCreateIdentityPresence(userId, authFamilyKey, primaryDomain)
  const fingerprintHash = generateDeviceFingerprint()
  const deviceFp = await recordTrustedDevice(presence.id, fingerprintHash, true)
  await markFingerprintTrusted(deviceFp.id, mfaRequired)

  await updatePresenceHealth(presence.id, {
    loginRequired: false,
    captchaTriggered: false,
    mfaRequired,
    seamless: !mfaRequired,
  })

  await scheduleRenewalWindow(presence)

  return presence.id
}
