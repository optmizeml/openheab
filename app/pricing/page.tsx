/**
 * Pricing Page
 * 
 * PHASE 6: Pricing page with upgrade moments
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Check, Zap } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'

interface Plan {
  id: string
  name: string
  price: string
  priceId?: string
  description: string
  features: string[]
  credits: number
  popular?: boolean
}

// V14: Starter / Growth / Pro + Enterprise book call
const plans: Plan[] = [
  {
    id: 'starter',
    name: 'Starter',
    price: '$29',
    priceId: process.env.NEXT_PUBLIC_STRIPE_STARTER_PRICE_ID,
    description: 'Get started',
    features: ['Connect one system', 'Limited routines', 'Browser only'],
    credits: 500,
  },
  {
    id: 'growth',
    name: 'Growth',
    price: '$99',
    priceId: process.env.NEXT_PUBLIC_STRIPE_GROWTH_PRICE_ID,
    description: 'Most popular',
    features: ['More routines', 'Packs directory', 'Runtime node', 'Assist mode'],
    credits: 2000,
    popular: true,
  },
  {
    id: 'pro',
    name: 'Pro',
    price: '$249',
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRO_PRICE_ID,
    description: 'Full capacity',
    features: ['Higher limits', 'All Growth features', 'Priority support'],
    credits: 10000,
  },
]

export default function PricingPage() {
  const router = useRouter()
  const supabase = createClient()
  const [currentPlan, setCurrentPlan] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [isSolo, setIsSolo] = useState(true) // V7: Default to solo
  const [soloMode, setSoloMode] = useState(true) // V7: Default to solo mode

  useEffect(() => {
    async function loadCurrentPlan() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (user) {
          const { data: subscription } = await supabase
            .from('user_subscriptions')
            .select('plan_id')
            .eq('user_id', user.id)
            .single()
          
          setCurrentPlan(subscription?.plan_id || 'free')
          
          // V7: Check if solo mode
          const { data: member } = await supabase
            .from('organization_members')
            .select('organization_id')
            .eq('user_id', user.id)
            .limit(1)
            .maybeSingle()
          
          if (member?.organization_id) {
            const { data: org } = await supabase
              .from('organizations')
              .select('profile_type')
              .eq('id', member.organization_id)
              .maybeSingle()
            
            setSoloMode((org?.profile_type || 'solo') === 'solo')
          }
        }
      } catch (error) {
        console.error('Failed to load current plan:', error)
      } finally {
        setLoading(false)
      }
    }
    loadCurrentPlan()
  }, [supabase])

  const handleUpgrade = async (planId: string) => {

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/auth/login?redirect=/pricing')
        return
      }

      // Create checkout session
      const response = await fetch('/api/stripe/create-checkout-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planId, planTier: planId.toUpperCase() }),
      })

      if (response.ok) {
        const data = await response.json()
        const url = data.url ?? data.sessionUrl
        if (url) window.location.href = url
        else alert('Checkout URL missing. Please try again.')
      } else {
        const error = await response.json()
        alert(`Failed to start checkout: ${error.message || 'Please try again'}`)
      }
    } catch (error: any) {
      console.error('Failed to upgrade:', error)
      alert('Failed to start checkout. Please try again.')
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 py-12 px-4">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-3xl font-bold text-slate-900 mb-2">Pricing</h1>
          <p className="text-slate-600 max-w-xl mx-auto">
            Starter, Growth, Pro. Enterprise: book a call.
          </p>
        </div>

        {/* Plans */}
        <div className="grid gap-6 mb-12 grid-cols-1 md:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.id}
              className={`p-6 relative ${plan.popular ? 'border-2 border-indigo-500 shadow-lg' : ''}`}
            >
              {plan.popular && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2 bg-indigo-600 text-white">
                  Most Popular
                </Badge>
              )}
              
              <div className="space-y-4">
                <div>
                  <h3 className="text-2xl font-bold text-slate-900 mb-1">{plan.name}</h3>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-slate-900">{plan.price}</span>
                    {plan.price !== '$0' && (
                      <span className="text-slate-600">/month</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 mt-2">{plan.description}</p>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <div className="flex items-center gap-2 mb-4">
                    <Zap className="h-5 w-5 text-indigo-600" />
                    <span className="font-semibold text-slate-900">{plan.credits.toLocaleString()} credits/month</span>
                  </div>
                  
                  <ul className="space-y-2">
                    {plan.features.map((feature, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <Check className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                        <span className="text-sm text-slate-700">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  onClick={() => handleUpgrade(plan.id)}
                  disabled={loading || currentPlan === plan.id}
                  className={`w-full ${
                    plan.popular
                      ? 'bg-indigo-600 hover:bg-indigo-700'
                      : 'bg-slate-900 hover:bg-slate-800'
                  }`}
                  size="lg"
                >
                  {loading ? (
                    'Loading...'
                  ) : currentPlan === plan.id ? (
                    'Current Plan'
                  ) : plan.id === 'starter' ? (
                    'Get started'
                  ) : (
                    'Upgrade'
                  )}
                </Button>
              </div>
            </Card>
          ))}
        </div>

        <div className="text-center mb-12">
          <Card className="inline-block p-6 border-2 border-slate-200">
            <h3 className="text-xl font-bold text-slate-900 mb-1">Enterprise</h3>
            <p className="text-sm text-slate-600 mb-4">SOC2, SSO, audit. Dedicated support.</p>
            <Button asChild variant="outline" size="lg">
              <a href={process.env.NEXT_PUBLIC_ENTERPRISE_BOOK_URL || '/enterprise'} target="_blank" rel="noopener noreferrer">
                Book a call
              </a>
            </Button>
          </Card>
        </div>

        <p className="text-center text-sm text-slate-500 mb-8">
          Connectors are optional until needed.
        </p>

        {/* FAQ */}
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl font-bold text-slate-900 mb-6 text-center">Frequently Asked Questions</h2>
          <div className="space-y-4">
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900 mb-2">What are credits?</h3>
              <p className="text-sm text-slate-600">
                Credits are our way of measuring value, not usage. Each action costs credits based on complexity.
                Credits reset monthly. No per-action billing, no token counting.
              </p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900 mb-2">What happens if I run out of credits?</h3>
              <p className="text-sm text-slate-600">
                You can upgrade to a higher tier, or wait until next month when credits reset. 
                We'll notify you when you're running low.
              </p>
            </Card>
            <Card className="p-4">
              <h3 className="font-semibold text-slate-900 mb-2">Can I change plans anytime?</h3>
              <p className="text-sm text-slate-600">
                Yes! Upgrade or downgrade anytime. Changes take effect immediately. 
                Downgrades apply at the end of your billing period.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
