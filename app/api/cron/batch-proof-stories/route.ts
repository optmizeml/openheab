/**
 * PHASE 7: Daily Batch Story Generator
 * 
 * Cron job that batches monitor-triggered proof stories into daily summaries
 * Runs daily to create batch stories for the previous day
 */

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { generateDailyBatchStory, saveProofStory } from '@/lib/executeos/proof-story-generator'
import type { RouteClassification } from '@/lib/protocol/assert-route-classification'

export const ROUTE_CLASS = 'INTERNAL_CONTROL' as const

export async function POST(request: NextRequest) {
  // Verify cron secret if needed
  const authHeader = request.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = await createClient()
  
  // Get yesterday's date
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const batchDate = yesterday.toISOString().split('T')[0]
  
  // Find all users with monitor-triggered stories from yesterday
  const { data: stories, error } = await supabase
    .from('proof_stories')
    .select('user_id, id, outcome_type, impact_value')
    .eq('monitor_triggered', true)
    .eq('batch_date', batchDate)
    .eq('visibility', 'private')
  
  if (error) {
    console.error('Failed to fetch monitor-triggered stories:', error)
    return NextResponse.json({ error: 'Failed to fetch stories' }, { status: 500 })
  }
  
  if (!stories || stories.length === 0) {
    return NextResponse.json({ message: 'No stories to batch', batchDate })
  }
  
  // Group stories by user
  const storiesByUser = new Map<string, typeof stories>()
  for (const story of stories) {
    const userId = story.user_id
    if (!storiesByUser.has(userId)) {
      storiesByUser.set(userId, [])
    }
    storiesByUser.get(userId)!.push(story)
  }
  
  // Generate batch story for each user
  const batchStories: Array<{ userId: string; storyId: string }> = []
  
  for (const [userId, userStories] of storiesByUser.entries()) {
    try {
      const batchStory = await generateDailyBatchStory(userId, batchDate, userStories as any)
      if (batchStory) {
        await saveProofStory(batchStory)
        batchStories.push({ userId, storyId: batchStory.id })
      }
    } catch (error) {
      console.error(`Failed to generate batch story for user ${userId}:`, error)
    }
  }
  
  return NextResponse.json({
    message: 'Batch stories generated',
    batchDate,
    batchCount: batchStories.length,
    batches: batchStories,
  })
}
