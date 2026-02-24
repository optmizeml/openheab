/**
 * V14 — Enterprise: no prices, book call CTA
 */

import Link from 'next/link'
import { OpenHeabLogo } from '@/components/brand/OpenHeabLogo'
import { CheckCircle2 } from 'lucide-react'

const ENTERPRISE_BOOK_URL = process.env.ENTERPRISE_BOOK_URL || 'https://calendly.com'

export const dynamic = 'force-dynamic'

export default function EnterprisePage() {
  return (
    <div className="min-h-screen bg-[#0B0F14] text-[#F5F7FA]">
      <header className="max-w-3xl mx-auto px-4 pt-8">
        <OpenHeabLogo showSymbol size="md" variant="light" />
      </header>
      <main className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-white mb-2">Enterprise</h1>
        <p className="text-[#9CA3AF] mb-10 max-w-md mx-auto">
          SOC2, SSO, audit logs. Dedicated support and SLA.
        </p>
        <ul className="text-left max-w-sm mx-auto space-y-3 text-sm text-[#E5E7EB] mb-10">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />
            SOC2 compliance
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />
            SSO and directory
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />
            Audit logs
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />
            Dedicated support
          </li>
        </ul>
        <a
          href={ENTERPRISE_BOOK_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block min-h-[44px] px-8 py-3 rounded-lg bg-white text-slate-900 font-medium hover:bg-slate-100 transition-colors"
        >
          Book a call
        </a>
      </main>
    </div>
  )
}
