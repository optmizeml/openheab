/**
 * PERMANENT OWNERSHIP LAYER - Forgetting Index
 * 
 * PHASE 6: Track what users stop interacting with and mark as "managed automatically"
 */

import { createClient } from '@/lib/supabase/server'

/**
 * Record user interaction with a category
 */
export async function recordCategoryInteraction(
  userId: string,
  category: string
): Promise<void> {
  const supabase = await createClient()

  await supabase
    .from('forgetting_index')
    .upsert({
      user_id: userId,
      category,
      last_interaction_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, {
      onConflict: 'user_id,category',
    })
}

/**
 * Check for categories that should be marked as automatic
 * (14 days without interaction)
 */
export async function checkForAutomaticCategories(userId: string): Promise<string[]> {
  const supabase = await createClient()
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)

  const { data } = await supabase
    .from('forgetting_index')
    .select('category, last_interaction_at, marked_automatic_at')
    .eq('user_id', userId)
    .is('marked_automatic_at', null)
    .lt('last_interaction_at', fourteenDaysAgo.toISOString())

  if (!data || data.length === 0) {
    return []
  }

  const automaticCategories: string[] = []

  for (const record of data) {
    await supabase
      .from('forgetting_index')
      .update({
        marked_automatic_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('category', record.category)

    automaticCategories.push(record.category)
  }

  return automaticCategories
}

/**
 * Get categories marked as automatic
 */
export async function getAutomaticCategories(userId: string): Promise<string[]> {
  const supabase = await createClient()

  const { data } = await supabase
    .from('forgetting_index')
    .select('category')
    .eq('user_id', userId)
    .not('marked_automatic_at', 'is', null)

  return data?.map((r) => r.category) || []
}
