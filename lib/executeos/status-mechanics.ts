/**
 * PHASE 7: Status Mechanics
 * 
 * Premium feel with:
 * - "Operating level"
 * - Streaks (days saved)
 * - Leaderboard opt-in
 * - "Handled while away" moments
 */

import { createClient } from '@/lib/supabase/server'

export interface OperatingLevel {
  level: number
  name: string
  description: string
  tasksCompleted: number
  timeSaved: number
  nextLevelAt: number
  progress: number // 0-100
}

export interface Streak {
  currentStreak: number
  longestStreak: number
  lastActiveDate: string
  streakType: 'days_saved' | 'tasks_completed' | 'consecutive_days'
}

export interface LeaderboardEntry {
  userId: string
  userName: string
  score: number
  rank: number
  metric: 'time_saved' | 'tasks_completed' | 'streak'
}

export interface HandledWhileAway {
  count: number
  tasks: Array<{
    task: string
    completedAt: string
    timeSaved: number
  }>
  totalTimeSaved: number
}

/**
 * Get user's operating level
 */
export async function getOperatingLevel(userId: string): Promise<OperatingLevel> {
  const supabase = await createClient()
  
  // Get user stats
  const { data: receipts } = await supabase
    .from('outcome_receipts')
    .select('time_saved, actions_completed')
    .eq('user_id', userId)
  
  const totalTasks = receipts?.length || 0
  const totalTimeSaved = receipts?.reduce((sum, r) => sum + (r.time_saved || 0), 0) || 0
  
  // Calculate level (every 10 tasks = 1 level, or every 5 hours saved = 1 level)
  const levelFromTasks = Math.floor(totalTasks / 10)
  const levelFromTime = Math.floor(totalTimeSaved / 300) // 300 minutes = 5 hours
  const level = Math.max(1, Math.max(levelFromTasks, levelFromTime))
  
  const levelNames = [
    'Beginner',
    'Operator',
    'Pro Operator',
    'Elite Operator',
    'Master Operator',
    'Legendary Operator',
  ]
  
  const levelName = levelNames[Math.min(level - 1, levelNames.length - 1)] || `Level ${level}`
  
  // Calculate next level requirements
  const nextLevelAt = level * 10 // Next level requires 10 more tasks
  const progress = totalTasks >= nextLevelAt ? 100 : (totalTasks % 10) * 10
  
  return {
    level,
    name: levelName,
    description: `Completed ${totalTasks} tasks, saved ${Math.round(totalTimeSaved / 60)} hours`,
    tasksCompleted: totalTasks,
    timeSaved: totalTimeSaved,
    nextLevelAt,
    progress,
  }
}

/**
 * Get user's streak
 */
export async function getStreak(userId: string): Promise<Streak> {
  const supabase = await createClient()
  
  // Get receipts ordered by date
  const { data: receipts } = await supabase
    .from('outcome_receipts')
    .select('created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  
  if (!receipts || receipts.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      lastActiveDate: new Date().toISOString(),
      streakType: 'days_saved',
    }
  }
  
  // Calculate current streak (consecutive days with at least one task)
  let currentStreak = 0
  let longestStreak = 0
  let tempStreak = 0
  let lastDate: string | null = null
  
  for (const receipt of receipts) {
    const receiptDate = new Date(receipt.created_at).toDateString()
    
    if (lastDate === null) {
      lastDate = receiptDate
      currentStreak = 1
      tempStreak = 1
      continue
    }
    
    const daysDiff = Math.floor(
      (new Date(receiptDate).getTime() - new Date(lastDate).getTime()) / (1000 * 60 * 60 * 24)
    )
    
    if (daysDiff === 0) {
      // Same day, continue streak
      tempStreak++
    } else if (daysDiff === 1) {
      // Consecutive day
      tempStreak++
      currentStreak = Math.max(currentStreak, tempStreak)
    } else {
      // Streak broken
      longestStreak = Math.max(longestStreak, tempStreak)
      tempStreak = 1
    }
    
    lastDate = receiptDate
  }
  
  longestStreak = Math.max(longestStreak, tempStreak)
  
  return {
    currentStreak,
    longestStreak,
    lastActiveDate: receipts[0].created_at,
    streakType: 'days_saved',
  }
}

/**
 * Get leaderboard (opt-in)
 */
export async function getLeaderboard(
  metric: 'time_saved' | 'tasks_completed' | 'streak' = 'time_saved',
  limit: number = 10
): Promise<LeaderboardEntry[]> {
  const supabase = await createClient()
  
  // Get users who opted into leaderboard
  const { data: users } = await supabase
    .from('users')
    .select('id, email, full_name')
    .eq('leaderboard_opt_in', true)
    .limit(100) // Get more users to calculate ranks
  
  if (!users || users.length === 0) {
    return []
  }
  
  // Get stats for each user
  const entries: LeaderboardEntry[] = []
  
  for (const user of users) {
    let score = 0
    
    if (metric === 'time_saved') {
      const { data: receipts } = await supabase
        .from('outcome_receipts')
        .select('time_saved')
        .eq('user_id', user.id)
      
      score = receipts?.reduce((sum, r) => sum + (r.time_saved || 0), 0) || 0
    } else if (metric === 'tasks_completed') {
      const { count } = await supabase
        .from('outcome_receipts')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
      
      score = count || 0
    } else if (metric === 'streak') {
      const streak = await getStreak(user.id)
      score = streak.currentStreak
    }
    
    entries.push({
      userId: user.id,
      userName: user.full_name || user.email || 'Anonymous',
      score,
      rank: 0, // Will be set after sorting
      metric,
    })
  }
  
  // Sort by score and assign ranks
  entries.sort((a, b) => b.score - a.score)
  entries.forEach((entry, index) => {
    entry.rank = index + 1
  })
  
  return entries.slice(0, limit)
}

/**
 * Get "handled while away" moments
 */
export async function getHandledWhileAway(
  userId: string,
  since?: string
): Promise<HandledWhileAway> {
  const supabase = await createClient()
  
  const sinceDate = since || new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() // Last 24 hours
  
  // Get tasks completed while user was away (background execution)
  const { data: receipts } = await supabase
    .from('outcome_receipts')
    .select('task, outcome, created_at, time_saved')
    .eq('user_id', userId)
    .gte('created_at', sinceDate)
    .order('created_at', { ascending: false })
  
  const tasks = (receipts || []).map(r => ({
    task: r.task,
    completedAt: r.created_at,
    timeSaved: r.time_saved || 0,
  }))
  
  const totalTimeSaved = tasks.reduce((sum, t) => sum + t.timeSaved, 0)
  
  return {
    count: tasks.length,
    tasks,
    totalTimeSaved,
  }
}
