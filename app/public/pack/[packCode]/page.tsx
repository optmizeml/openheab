/**
 * V13.7 — Public pack page. EVIDENCE_INFRA. No PII. Mobile-first.
 */

import { notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { getPackByCode, validatePackCode } from '@/lib/v13_7/pack-engine'
import { getTemplateByCode } from '@/lib/v13_5/routine-template-engine'
import { createServiceClient } from '@/lib/supabase/service'
import { PackPageClient } from './pack-page-client'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const revalidate = 60

function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function requiredSystemsLine(categories: string[]): string {
  const labels: Record<string, string> = {
    billing: 'Billing',
    email: 'Email',
    support: 'Support',
    dev: 'Dev',
    general: 'General',
  }
  const list = [...new Set(categories)].map((c) => labels[c] ?? c).filter(Boolean)
  return list.length ? `Needs: ${list.join(', ')}` : 'Works with your systems'
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ packCode: string }>
}) {
  const { packCode } = await params
  if (!validatePackCode(packCode)) return { title: 'Not found' }
  const supabase = await createClient()
  const pack = await getPackByCode(supabase, packCode)
  if (!pack) return { title: 'Not found' }
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
  return {
    title: pack.title,
    description: pack.summary,
    openGraph: {
      title: pack.title,
      description: pack.summary,
      images: [{ url: `${baseUrl}/og/pack.png`, width: 1200, height: 630, alt: pack.title }],
    },
  }
}

export default async function PublicPackPage({
  params,
}: {
  params: Promise<{ packCode: string }>
}) {
  const { packCode } = await params
  if (!validatePackCode(packCode)) notFound()
  const supabase = await createClient()
  const pack = await getPackByCode(supabase, packCode)
  if (!pack) notFound()

  const service = createServiceClient()
  const titles: string[] = []
  for (const code of pack.template_codes) {
    const t = await getTemplateByCode(service, code)
    if (t) titles.push(t.title)
  }

  const installs7d = (pack as { installs_7d?: number }).installs_7d ?? 0
  const installCount = pack.install_count ?? 0

  return (
    <main className="min-h-screen bg-slate-50 p-4 max-w-lg mx-auto flex flex-col gap-6">
      <section>
        <div className="flex flex-wrap items-center gap-2 mb-1">
          {installs7d >= 10 && (
            <span className="inline-block px-2 py-0.5 rounded text-xs font-medium bg-slate-200 text-slate-700">
              Popular this week
            </span>
          )}
        </div>
        <h1 className="text-xl font-medium text-slate-900">{pack.title}</h1>
        <p className="text-sm text-slate-600 mt-1">{pack.summary}</p>
        {installCount > 0 && (
          <p className="text-xs text-slate-500 mt-1">Installed {formatCount(installCount)} times</p>
        )}
      </section>
      <section>
        <p className="text-sm font-medium text-slate-700">Included routines</p>
        <ul className="mt-1 list-disc list-inside text-sm text-slate-600">
          {titles.map((title, i) => (
            <li key={i}>{title}</li>
          ))}
        </ul>
      </section>
      <section className="text-sm text-slate-600">
        <p>{requiredSystemsLine(pack.required_system_categories)}</p>
      </section>
      <section>
        <Link
          href={`/public/pack/${packCode}/install`}
          className="inline-flex items-center justify-center min-h-[44px] px-6 py-3 rounded-lg bg-slate-900 text-white text-sm font-medium"
        >
          Install pack
        </Link>
        <p className="text-xs text-slate-500 mt-2">Does not share your accounts.</p>
      </section>
      <section className="flex flex-col gap-2">
        <Link href="/public/templates" className="text-sm text-slate-500 underline">
          See routines
        </Link>
        <Link href="/public/packs" className="text-sm text-slate-500 underline">
          Also in: Featured &amp; Trending
        </Link>
      </section>
      <PackPageClient packCode={packCode} />
    </main>
  )
}
