/**
 * PHASE 7: Founder Supervision Panel
 * 
 * Shows active experiments, auto changes, improvement %
 * Founder can freeze system if needed
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { OptimizerClient } from '@/components/optimization/optimizer-client'
import { getUnresolvedInsights } from '@/lib/optimization/insights'

export default async function OptimizerPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  // TODO: Add proper internal auth check
  if (!user) {
    redirect('/auth/login')
  }
  
  // Get system control state
  const { data: control } = await supabase
    .from('optimizer_control')
    .select('*')
    .eq('id', 'main')
    .single()
  
  // Get active experiments
  const { data: activeVariants } = await supabase
    .from('copy_variants')
    .select('*')
    .eq('active', true)
    .order('performance_score', { ascending: false })
  
  // Get recent optimization logs
  const { data: recentLogs } = await supabase
    .from('optimization_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20)
  
  // Get unresolved insights
  const insights = await getUnresolvedInsights()
  
  return (
    <div className="min-h-screen bg-slate-50 p-8">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-4xl font-bold text-slate-900">
            Autonomous Optimizer
          </h1>
          {control && (
            <div className="flex items-center gap-4">
              {control.system_frozen ? (
                <div className="px-4 py-2 bg-red-100 text-red-900 rounded-lg">
                  System Frozen
                </div>
              ) : (
                <div className="px-4 py-2 bg-emerald-100 text-emerald-900 rounded-lg">
                  System Active
                </div>
              )}
            </div>
          )}
        </div>
        
        <OptimizerClient
          userId={user.id}
          systemFrozen={control?.system_frozen || false}
          activeVariants={activeVariants || []}
          recentLogs={recentLogs || []}
          insights={insights}
        />
      </div>
    </div>
  )
}
