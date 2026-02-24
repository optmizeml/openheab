/**
 * PUBLIC — Edge Install Destination
 * Browser-specific install page for Edge Add-ons
 */

import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default function EdgeInstallPage() {
  const edgeStoreLink = process.env.NEXT_PUBLIC_EDGE_STORE_LINK || process.env.NEXT_PUBLIC_CHROME_STORE_LINK || '#'
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-xl mx-auto px-6 py-16">
        <h1 className="text-2xl font-normal text-slate-900 mb-12 text-center">Install</h1>
        
        <div className="space-y-8">
          <div>
            <h2 className="text-lg font-normal text-slate-900 mb-4">Step 1: Install extension</h2>
            <a
              href={edgeStoreLink}
              target="_blank"
              rel="noopener noreferrer"
              className="block px-4 py-3 bg-slate-900 text-white rounded text-center text-sm hover:bg-slate-800"
            >
              Edge Add-ons
            </a>
            <p className="text-xs text-slate-500 mt-2">
              Or download <Link href={`${baseUrl}/public/install/edge/zip`} className="underline">direct zip</Link>
            </p>
          </div>

          <div>
            <h2 className="text-lg font-normal text-slate-900 mb-4">Step 2: Pair</h2>
            <p className="text-sm text-slate-600 mb-4">
              Open the extension panel and click &quot;Pair&quot;.
            </p>
            <Link
              href={`${baseUrl}/public/install?pair=1`}
              className="block px-4 py-3 bg-slate-900 text-white rounded text-center text-sm hover:bg-slate-800"
            >
              Open pairing page
            </Link>
          </div>

          <div>
            <h2 className="text-lg font-normal text-slate-900 mb-4">Step 3: Run safe steps</h2>
            <p className="text-sm text-slate-600">
              After pairing, bind a subject and click &quot;Run all safe steps&quot;.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
