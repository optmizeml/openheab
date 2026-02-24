'use client'

import { useSearchParams, useRouter } from 'next/navigation'
import { useState } from 'react'

export function LandingInstallBanner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const installCode = searchParams.get('install')
  const [dismissed, setDismissed] = useState(false)

  if (!installCode || !/^[a-zA-Z0-9]{6,16}$/.test(installCode) || dismissed) {
    return null
  }

  const handleContinue = () => {
    router.push(`/auth/login?redirect=${encodeURIComponent(`/app/routines?install=${installCode}`)}`)
  }

  const handleDismiss = () => {
    setDismissed(true)
    const params = new URLSearchParams(searchParams.toString())
    params.delete('install')
    router.replace(`/public/landing?${params}`)
  }

  return (
    <div className="border-b border-slate-200 bg-slate-50">
      <div className="max-w-4xl mx-auto px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-slate-700 flex-1">Install this routine after sign-in.</p>
          <div className="flex gap-2 shrink-0">
            <button
              type="button"
              onClick={handleContinue}
              className="min-h-[44px] px-4 rounded-lg bg-slate-900 text-white text-sm font-medium"
            >
              Continue
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] px-4 rounded-lg border border-slate-200 text-slate-600 text-sm font-medium"
            >
              Not now
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
