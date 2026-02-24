/**
 * PHASE 4: Assignment Routing for Notifications
 * 
 * Route needs_you notifications to assigned users or all operators
 */

import { getNeedsYouRecipients } from './responsibilities'
import { sendNotification } from '@/lib/executeos/notifications'

/**
 * Send needs_you notification with assignment routing
 */
export async function sendNeedsYouNotification(
  responsibilityId: string,
  goalId: string,
  runId: string,
  message: string
): Promise<void> {
  const recipients = await getNeedsYouRecipients(responsibilityId)
  
  // Send notification to all recipients
  for (const userId of recipients) {
    await sendNotification(
      userId,
      'input_required',
      'Action Required',
      message,
      {
        actionUrl: `/app/goals/${goalId}?runId=${runId}`,
        actionLabel: 'Review',
        priority: 'high',
        data: {
          responsibilityId,
          goalId,
          runId,
        },
      }
    )
  }
}
