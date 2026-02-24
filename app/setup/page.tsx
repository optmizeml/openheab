'use client'

import { useState, useEffect } from 'react'
import { validateEnv } from '@/lib/env'
import { createClient } from '@/lib/supabase/client'

export default function SetupPage() {
  const [envStatus, setEnvStatus] = useState<{ valid: boolean; missing: string[]; error?: any } | null>(null)
  const [supabaseTest, setSupabaseTest] = useState<{ status: 'idle' | 'testing' | 'success' | 'error'; message?: string }>({ status: 'idle' })
  const [isDev, setIsDev] = useState(false)

  useEffect(() => {
    setIsDev(process.env.NODE_ENV === 'development')
    const result = validateEnv()
    setEnvStatus({
      valid: result.valid,
      missing: result.missing || [],
      error: result.error,
    })
  }, [])

  const testSupabase = async () => {
    setSupabaseTest({ status: 'testing' })
    try {
      const supabase = createClient()
      const { data, error } = await supabase.from('subscription_plans').select('id').limit(1)
      
      if (error) {
        setSupabaseTest({ status: 'error', message: error.message })
      } else {
        setSupabaseTest({ status: 'success', message: 'Connection successful!' })
      }
    } catch (error: any) {
      setSupabaseTest({ status: 'error', message: error.message || 'Connection failed' })
    }
  }

  if (!isDev) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="max-w-md w-full bg-white rounded-lg shadow-md p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Setup Page</h1>
          <p className="text-gray-600">This page is only available in development mode.</p>
        </div>
      </div>
    )
  }

  const requiredVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'OPENAI_API_KEY',
  ]

  const optionalVars = [
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'GOOGLE_CLIENT_ID',
    'GOOGLE_CLIENT_SECRET',
    'SLACK_CLIENT_ID',
    'SLACK_CLIENT_SECRET',
  ]

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">🔧 Local Setup</h1>
          <p className="text-gray-600">Environment configuration status</p>
        </div>

        {/* Environment Status */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Environment Variables</h2>
          
          {envStatus?.valid ? (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-green-800 font-medium">✅ All required environment variables are set!</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-800 font-medium mb-2">❌ Missing Required Variables:</p>
                <ul className="list-disc list-inside text-red-700 space-y-1">
                  {envStatus?.missing
                    ?.filter(key => requiredVars.includes(key))
                    .map(key => (
                      <li key={key} className="font-mono text-sm">{key}</li>
                    ))}
                </ul>
              </div>
              
              {envStatus?.missing?.some(key => optionalVars.includes(key)) && (
                <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-yellow-800 font-medium mb-2">⚠️ Missing Optional Variables:</p>
                  <ul className="list-disc list-inside text-yellow-700 space-y-1">
                    {envStatus.missing
                      .filter(key => optionalVars.includes(key))
                      .map(key => (
                        <li key={key} className="font-mono text-sm">{key}</li>
                      ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="mt-6">
            <h3 className="text-lg font-medium mb-3">Setup Instructions:</h3>
            <ol className="list-decimal list-inside space-y-2 text-sm text-gray-700">
              <li>Copy <code className="bg-gray-100 px-1 rounded">.env.example</code> to <code className="bg-gray-100 px-1 rounded">.env.local</code></li>
              <li>Fill in all required environment variables</li>
              <li>Restart your dev server: <code className="bg-gray-100 px-1 rounded">npm run dev</code></li>
              <li>Refresh this page to verify configuration</li>
            </ol>
          </div>
        </div>

        {/* Supabase Connection Test */}
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4">Supabase Connection</h2>
          
          <button
            onClick={testSupabase}
            disabled={!envStatus?.valid || supabaseTest.status === 'testing'}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {supabaseTest.status === 'testing' ? 'Testing...' : 'Test Connection'}
          </button>

          {supabaseTest.status === 'success' && (
            <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-green-800">✅ {supabaseTest.message}</p>
            </div>
          )}

          {supabaseTest.status === 'error' && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-800">❌ {supabaseTest.message}</p>
            </div>
          )}
        </div>

        {/* Quick Links */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Quick Links</h2>
          <div className="space-y-2">
            <a href="/auth/login" className="block text-blue-600 hover:underline">→ Go to Login</a>
            <a href="/" className="block text-blue-600 hover:underline">→ Go to Home</a>
          </div>
        </div>
      </div>
    </div>
  )
}
