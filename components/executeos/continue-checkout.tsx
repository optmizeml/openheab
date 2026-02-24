'use client'

/**
 * PHASE 3: Continue Flow Component
 * 
 * Handles checkout → redirect → verify → activate → resume
 */

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ArrowRight, Loader2 } from 'lucide-react'
import { useRouter, useSearchParams } from 'next/navigation'

interface ContinueCheckoutProps {
  userId: string
  planId?: 'pro' | 'elite'
}

export function ContinueCheckout({ userId, planId = 'pro' }: ContinueCheckoutProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const success = searchParams.get('success')
  const canceled = searchParams.get('canceled')
  
  const verifySubscription = async () => {
    try {
      const res = await fetch('/api/billing/verify', { method: 'POST' })
      if (res.ok) {
        // Subscription verified, entitlements activated
        // Show confirmation message briefly, then redirect
        setTimeout(() => {
          router.push('/app?payment=success')
        }, 2000)
      }
    } catch (error) {
      console.error('Failed to verify subscription:', error)
    }
  }
  
  useEffect(() => {
    // PHASE 7: After successful payment, verify and show confirmation
    if (success) {
      verifySubscription()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [success])
  
  const handleContinue = async () => {
    setLoading(true)
    setError(null)
    
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      })
      
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create checkout session')
      }
      
      const { sessionUrl } = await res.json()
      
      // Redirect to Stripe checkout
      if (sessionUrl) {
        window.location.href = sessionUrl
      } else {
        throw new Error('No checkout URL received')
      }
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
      setLoading(false)
    }
  }
  
  if (success) {
    return (
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-100 mb-4">
          <ArrowRight className="h-8 w-8 text-emerald-600" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">
          ExecutionOS is now continuing all guards
        </h2>
        <p className="text-slate-600">
          Your responsibilities are resuming automatically...
        </p>
      </div>
    )
  }
  
  if (canceled) {
    return (
      <div className="text-center space-y-4">
        <p className="text-slate-600">Checkout was canceled. You can try again anytime.</p>
        <Button onClick={handleContinue} size="lg" className="bg-emerald-600 hover:bg-emerald-700 text-white">
          Try Again
          <ArrowRight className="h-4 w-4 ml-2" />
        </Button>
      </div>
    )
  }
  
  return (
    <div className="text-center space-y-4">
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
          {error}
        </div>
      )}
      <Button
        onClick={handleContinue}
        size="lg"
        disabled={loading}
        className="bg-emerald-600 hover:bg-emerald-700 text-white"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Creating checkout session...
          </>
        ) : (
          <>
            Keep Protection Active
            <ArrowRight className="h-4 w-4 ml-2" />
          </>
        )}
      </Button>
      <p className="text-xs text-slate-500">
        Keep your guards watching your accounts
      </p>
    </div>
  )
}
