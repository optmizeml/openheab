/**
 * V13.5 — Public routine template page. EVIDENCE_INFRA. No PII. Mobile-first.
 */

import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createServiceClient } from '@/lib/supabase/service'
import { getTemplateByCode } from '@/lib/v13_5/routine-template-engine'
import { TemplatePageClient } from './template-page-client'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const revalidate = 60

function scheduleLine(schedule: string): string {
  if (schedule.startsWith('DAILY@')) {
    const time = schedule.slice(6)
    return `Runs daily at ${time.replace(':', ':')}`
  }
  if (schedule.startsWith('WEEKLY@')) {
    const parts = schedule.split('@')
    const day = parts[1] ?? 'day'
    const time = parts[2] ?? ''
    return `Runs weekly on ${day} at ${time}`
  }
  if (schedule.startsWith('EVERY@')) {
    const m = schedule.match(/EVERY@(\d+)m/)
    const min = m?.[1] ?? '60'
    return `Runs every ${min} minutes`
  }
  return `Runs on schedule`
}

function requiredSystemLabel(category: string): string {
  const labels: Record<string, string> = {
    email: 'Works with email',
    billing: 'Works with billing',
    support: 'Works with support',
    dev: 'Works with dev tools',
    deploy: 'Works with deploy',
    general: 'Works with your systems',
  }
  return labels[category] ?? labels.general
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ templateCode: string }>
}) {
  const { templateCode } = await params
  if (!/^[a-zA-Z0-9]{6,16}$/.test(templateCode)) return { title: 'Not found' }
  const service = createServiceClient()
  const template = await getTemplateByCode(service, templateCode)
  if (!template) return { title: 'Not found' }
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
  return {
    title: template.title,
    description: template.summary,
    openGraph: {
      title: template.title,
      description: template.summary,
      images: [{ url: `${baseUrl}/og/routine.png`, width: 1200, height: 630, alt: template.title }],
    },
  }
}

export default async function PublicRoutineTemplatePage({
  params,
}: {
  params: Promise<{ templateCode: string }>
}) {
  const { templateCode } = await params
  if (!/^[a-zA-Z0-9]{6,16}$/.test(templateCode)) notFound()
  const service = createServiceClient()
  const template = await getTemplateByCode(service, templateCode)
  if (!template) notFound()

  return (
    <main className="min-h-screen bg-slate-50 p-4 max-w-lg mx-auto flex flex-col gap-6">
      <section>
        <h1 className="text-xl font-medium text-slate-900">{template.title}</h1>
        <p className="text-sm text-slate-600 mt-1">{template.summary}</p>
      </section>
      <section className="text-sm text-slate-600">
        <p>{scheduleLine(template.schedule)}</p>
        <p className="mt-1">{requiredSystemLabel(template.required_system_category)}</p>
      </section>
      <section>
        <p className="text-sm text-slate-500">{template.why}</p>
      </section>
      <section>
        <Link
          href={`/public/routine/${templateCode}/install`}
          className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-lg bg-slate-900 text-white text-sm font-medium"
        >
          Install
        </Link>
        <p className="text-xs text-slate-500 mt-2">Does not share your accounts.</p>
      </section>
      <section className="flex flex-col gap-2">
        <Link href="/public/templates" className="text-sm text-slate-500 underline">
          More routines
        </Link>
        <Link href="/public/landing" className="text-sm text-slate-500 underline">
          Proof strip
        </Link>
      </section>
      <TemplatePageClient templateCode={templateCode} />
    </main>
  )
}
