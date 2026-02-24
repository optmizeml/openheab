/**
 * PART 3: First User Flow
 * 
 * Step 1: Ask "What do you want us to watch for?"
 * Options: subscriptions, charges, refunds, invoices
 * Step 2: Connect account
 * Step 3: Immediately run detection
 */

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { CreditCard, Receipt, FileText, DollarSign } from 'lucide-react'
import { SetupFlowClient } from '@/components/onboarding/setup-flow-client'

export default async function SetupPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/auth/login')
  }
  
  // Check if user already has guards
  const { count: guardCount } = await supabase
    .from('responsibilities')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .in('state', ['stable', 'scaling', 'under_converting'])
  
  if (guardCount && guardCount > 0) {
    redirect('/app')
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 flex items-center justify-center p-4">
      <div className="max-w-2xl w-full">
        <Card className="border-0 shadow-lg">
          <CardHeader className="text-center">
            <CardTitle className="text-3xl font-bold text-slate-900 mb-2">
              What do you want us to watch for?
            </CardTitle>
            <p className="text-slate-600">
              Choose what ExecutionOS should protect for you
            </p>
          </CardHeader>
          <CardContent>
            <SetupFlowClient userId={user.id} />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
