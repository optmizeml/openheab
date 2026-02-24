/**
 * Push Notifications Service
 * 
 * Handles web push notifications via Service Worker
 * Supports FCM (Firebase Cloud Messaging) and native Web Push API
 */

import { createClient } from '@/lib/supabase/server'

export interface PushNotificationPayload {
  title: string
  body: string
  icon?: string
  badge?: string
  tag?: string
  data?: any
  requireInteraction?: boolean
  actions?: Array<{
    action: string
    title: string
    icon?: string
  }>
}

/**
 * Request notification permission
 */
export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) {
    return 'denied'
  }

  if (Notification.permission === 'granted') {
    return 'granted'
  }

  if (Notification.permission === 'default') {
    const permission = await Notification.requestPermission()
    return permission
  }

  return Notification.permission
}

/**
 * Subscribe to push notifications
 */
export async function subscribeToPushNotifications(
  userId: string
): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    console.warn('Push notifications not supported')
    return null
  }

  try {
    const registration = await navigator.serviceWorker.ready
    
    // Check if already subscribed
    const existingSubscription = await registration.pushManager.getSubscription()
    if (existingSubscription) {
      // Update subscription in database
      await savePushSubscription(userId, existingSubscription)
      return existingSubscription
    }

    // Request permission
    const permission = await requestNotificationPermission()
    if (permission !== 'granted') {
      console.warn('Notification permission denied')
      return null
    }

    // Subscribe to push service
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''
      ),
    })

    // Save subscription to database
    await savePushSubscription(userId, subscription)

    return subscription
  } catch (error) {
    console.error('Failed to subscribe to push notifications:', error)
    return null
  }
}

/**
 * Unsubscribe from push notifications
 */
export async function unsubscribeFromPushNotifications(
  userId: string
): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker.ready
    const subscription = await registration.pushManager.getSubscription()

    if (subscription) {
      await subscription.unsubscribe()
      await deletePushSubscription(userId)
      return true
    }

    return false
  } catch (error) {
    console.error('Failed to unsubscribe from push notifications:', error)
    return false
  }
}

/**
 * Send push notification to user
 */
export async function sendPushNotification(
  userId: string,
  payload: PushNotificationPayload
): Promise<boolean> {
  try {
    const supabase = await createClient()
    
    // Get user's push subscription
    const { data: subscription } = await supabase
      .from('push_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('enabled', true)
      .single()

    if (!subscription) {
      return false
    }

    // Send via API route (which will use web-push library)
    const response = await fetch('/api/notifications/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscription: subscription.subscription_data,
        payload,
      }),
    })

    return response.ok
  } catch (error) {
    console.error('Failed to send push notification:', error)
    return false
  }
}

/**
 * Save push subscription to database
 */
async function savePushSubscription(
  userId: string,
  subscription: PushSubscription
): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('push_subscriptions')
    .upsert({
      user_id: userId,
      subscription_data: subscription.toJSON(),
      enabled: true,
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id',
    })
}

/**
 * Delete push subscription from database
 */
async function deletePushSubscription(userId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('push_subscriptions')
    .delete()
    .eq('user_id', userId)
}

/**
 * Convert VAPID public key from base64 URL to Uint8Array
 */
function urlBase64ToUint8Array(base64String: string): BufferSource {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }

  return outputArray.buffer
}
