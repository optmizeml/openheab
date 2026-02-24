/**
 * PUBLIC — Runtime Node Install
 * Desktop side-by-side runtime distribution
 */

import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default function RuntimeInstallPage() {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'
  const runtimeNodeLink = process.env.NEXT_PUBLIC_RUNTIME_NODE_LINK || '#'
  const dockerImage = process.env.NEXT_PUBLIC_RUNTIME_DOCKER_IMAGE || 'executionos/runtime-node:latest'

  return (
    <div className="min-h-screen bg-white">
      <div className="max-w-xl mx-auto px-6 py-16">
        <h1 className="text-2xl font-normal text-slate-900 mb-12 text-center">Runtime Node</h1>
        
        <div className="space-y-8">
          <div>
            <h2 className="text-lg font-normal text-slate-900 mb-4">Step 1: Install</h2>
            <div className="space-y-4">
              <div>
                <a
                  href={runtimeNodeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-4 py-3 bg-slate-900 text-white rounded text-center text-sm hover:bg-slate-800 mb-2"
                >
                  Download
                </a>
                <p className="text-xs text-slate-500 text-center">Or run with Docker:</p>
                <code className="block px-4 py-2 bg-slate-50 rounded text-xs mt-2">
                  docker run -d {dockerImage}
                </code>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-normal text-slate-900 mb-4">Step 2: Pair</h2>
            <p className="text-sm text-slate-600 mb-4">
              Runtime node uses the same seamless pairing flow. Open the runtime console and click &quot;Pair&quot;.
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
              After pairing, runtime node can execute safe steps on desktop.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
