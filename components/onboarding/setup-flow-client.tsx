'use client'

/**
 * PART 3: Setup Flow Client Component
 */

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CreditCard, Receipt, FileText, DollarSign, ArrowRight, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'

interface SetupFlowClientProps {
  userId: string
}

type WatchOption = 'subscriptions' | 'charges' | 'refunds' | 'invoices'

export function SetupFlowClient({ userId }: SetupFlowClientProps) {
  const [selected, setSelected] = useState<WatchOption[]>([])
  const [step, setStep] = useState<'select' | 'connecting' | 'detecting'>('select')
  const router = useRouter()
  
  const options = [
    {
      id: 'subscriptions' as WatchOption,
      label: 'Subscriptions',
      description: 'Watch for recurring charges',
      icon: CreditCard,
      color: 'blue',
    },
    {
      id: 'charges' as WatchOption,
      label: 'Charges',
      description: 'Detect unexpected charges',
      icon: DollarSign,
      color: 'red',
    },
    {
      id: 'refunds' as WatchOption,
      label: 'Refunds',
      description: 'Collect refunds automatically',
      icon: Receipt,
      color: 'emerald',
    },
    {
      id: 'invoices' as WatchOption,
      label: 'Invoices',
      description: 'Collect and organize invoices',
      icon: FileText,
      color: 'purple',
    },
  ]
  
  const toggleOption = (optionId: WatchOption) => {
    if (selected.includes(optionId)) {
      setSelected(selected.filter(id => id !== optionId))
    } else {
      setSelected([...selected, optionId])
    }
  }
  
  const handleContinue = async () => {
    if (selected.length === 0) return
    
    setStep('connecting')
    
    // Create guards for selected options
    try {
      const res = await fetch('/api/onboarding/setup-guards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ watchTypes: selected }),
      })
      
      if (res.ok) {
        setStep('detecting')
        // Immediately trigger detection
        await fetch('/api/onboarding/run-detection', {
          method: 'POST',
        })
        
        // Redirect to app after a moment
        setTimeout(() => {
          router.push('/app')
        }, 2000)
      }
    } catch (error) {
      console.error('Failed to setup guards:', error)
      setStep('select')
    }
  }
  
  if (step === 'connecting') {
    return (
      <div className="text-center py-8">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600 mx-auto mb-4" />
        <p className="text-slate-600">Connecting your accounts...</p>
      </div>
    )
  }
  
  if (step === 'detecting') {
    return (
      <div className="text-center py-8">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600 mx-auto mb-4" />
        <p className="text-slate-600">Checking your accounts for issues...</p>
        <p className="text-sm text-slate-500 mt-2">This takes just a moment</p>
      </div>
    )
  }
  
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        {options.map((option) => {
          const Icon = option.icon
          const isSelected = selected.includes(option.id)
          
          return (
            <button
              key={option.id}
              onClick={() => toggleOption(option.id)}
              className={`p-4 rounded-lg border-2 transition-all text-left ${
                isSelected
                  ? `border-${option.color}-500 bg-${option.color}-50`
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <Icon className={`h-6 w-6 mb-2 text-${option.color}-600`} />
              <p className="font-medium text-slate-900">{option.label}</p>
              <p className="text-xs text-slate-600 mt-1">{option.description}</p>
            </button>
          )
        })}
      </div>
      
      <Button
        onClick={handleContinue}
        disabled={selected.length === 0}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white"
        size="lg"
      >
        Continue
        <ArrowRight className="h-4 w-4 ml-2" />
      </Button>
    </div>
  )
}
