import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { Sparkles } from 'lucide-react'

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50 px-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border-2 border-slate-200 p-8 text-center">
        <div className="flex justify-center mb-4">
          <Sparkles className="h-12 w-12 text-indigo-600" />
        </div>
        <h1 className="text-3xl font-bold text-slate-900 mb-2">404</h1>
        <p className="text-slate-600 mb-6">
          This page doesn't exist or has been moved.
        </p>
        <Button
          asChild
          className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white"
        >
          <Link href="/">Go to home</Link>
        </Button>
      </div>
    </div>
  )
}
