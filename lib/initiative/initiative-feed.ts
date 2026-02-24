/**
 * INITIATIVE ENGINE - Initiative Feed
 * 
 * PHASE 7: Chronological feed of proactive actions
 */

import { createClient } from '@/lib/supabase/server'

export type FeedType = 
  | 'handled_automatically'
  | 'followed_up_automatically'
  | 'prevented_automatically'

export interface InitiativeFeedItem {
  id: string
  userId: string
  feedType: FeedType
  title: string
  description: string
  domain?: string
  goalId?: string
  obligationCandidateId?: string
  occurredAt: Date
  metadata: Record<string, any>
}

/**
 * Add an item to the initiative feed
 */
export async function addToInitiativeFeed(
  item: {
    userId: string
    feedType: FeedType
    title: string
    description: string
    domain?: string
    goalId?: string
    obligationCandidateId?: string
    metadata?: Record<string, any>
  }
): Promise<InitiativeFeedItem> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('initiative_feed')
    .insert({
      user_id: item.userId,
      feed_type: item.feedType,
      title: item.title,
      description: item.description,
      domain: item.domain,
      goal_id: item.goalId,
      obligation_candidate_id: item.obligationCandidateId,
      metadata: item.metadata || {},
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to add to initiative feed: ${error.message}`)
  }

  return mapToInitiativeFeedItem(data)
}

/**
 * Get initiative feed for a user
 */
export async function getInitiativeFeed(
  userId: string,
  limit: number = 50
): Promise<InitiativeFeedItem[]> {
  const supabase = await createClient()

  const { data, error } = await supabase
    .from('initiative_feed')
    .select('*')
    .eq('user_id', userId)
    .order('occurred_at', { ascending: false })
    .limit(limit)

  if (error || !data) {
    return []
  }

  return data.map(mapToInitiativeFeedItem)
}

/**
 * Get feed summary counts
 */
export async function getFeedSummary(userId: string): Promise<{
  handled: number
  followedUp: number
  prevented: number
  total: number
}> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('initiative_feed')
    .select('feed_type')
    .eq('user_id', userId)

  if (!data) {
    return { handled: 0, followedUp: 0, prevented: 0, total: 0 }
  }

  const handled = data.filter(item => item.feed_type === 'handled_automatically').length
  const followedUp = data.filter(item => item.feed_type === 'followed_up_automatically').length
  const prevented = data.filter(item => item.feed_type === 'prevented_automatically').length

  return {
    handled,
    followedUp,
    prevented,
    total: data.length,
  }
}

// Helper functions

function mapToInitiativeFeedItem(row: any): InitiativeFeedItem {
  return {
    id: row.id,
    userId: row.user_id,
    feedType: row.feed_type,
    title: row.title,
    description: row.description,
    domain: row.domain,
    goalId: row.goal_id,
    obligationCandidateId: row.obligation_candidate_id,
    occurredAt: new Date(row.occurred_at),
    metadata: row.metadata || {},
  }
}
