/**
 * Diagnostics Drawer — DEBUG ONLY (/account?debug=1).
 * Operator Contract: never show stack traces or raw errors to the user in normal flow.
 * This drawer is for developers only; stack is shown here for debugging.
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { X, Copy, AlertCircle, CheckCircle2 } from 'lucide-react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'

interface ClientError {
  id: string
  timestamp: string
  message: string
  stack?: string
  url?: string
  requestId?: string
}

export function DiagnosticsDrawer() {
  const [errors, setErrors] = useState<ClientError[]>([])
  const [open, setOpen] = useState(false)

  useEffect(() => {
    // Listen for client errors
    const handleError = (event: ErrorEvent) => {
      const error: ClientError = {
        id: `err_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        timestamp: new Date().toISOString(),
        message: event.message || 'Unknown error',
        stack: event.error?.stack,
        url: window.location.href,
      }
      setErrors((prev) => [error, ...prev].slice(0, 20))
    }

    // Listen for unhandled promise rejections
    const handleRejection = (event: PromiseRejectionEvent) => {
      const error: ClientError = {
        id: `err_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        timestamp: new Date().toISOString(),
        message: event.reason?.message || String(event.reason) || 'Unhandled promise rejection',
        stack: event.reason?.stack,
        url: window.location.href,
      }
      setErrors((prev) => [error, ...prev].slice(0, 20))
    }

    window.addEventListener('error', handleError)
    window.addEventListener('unhandledrejection', handleRejection)

    // Load stored errors from localStorage
    const stored = localStorage.getItem('executeos_errors')
    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        setErrors(parsed.slice(0, 20))
      } catch (e) {
        // Ignore parse errors
      }
    }

    return () => {
      window.removeEventListener('error', handleError)
      window.removeEventListener('unhandledrejection', handleRejection)
    }
  }, [])

  // Persist errors to localStorage
  useEffect(() => {
    if (errors.length > 0) {
      localStorage.setItem('executeos_errors', JSON.stringify(errors))
    }
  }, [errors])

  const handleCopyDebugBundle = async () => {
    const debugBundle = {
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href,
      errors: errors.map(e => ({
        message: e.message,
        timestamp: e.timestamp,
        url: e.url,
        requestId: e.requestId,
      })),
      localStorage: {
        keys: Object.keys(localStorage).filter(k => k.startsWith('executeos_')),
      },
    }

    const text = JSON.stringify(debugBundle, null, 2)
    await navigator.clipboard.writeText(text)
    alert('Debug bundle copied to clipboard')
  }

  // Only show if debug=1 in URL
  const [showDebug, setShowDebug] = useState(false)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setShowDebug(params.get('debug') === '1')
  }, [])

  if (!showDebug) return null

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="fixed bottom-4 right-4 z-50 bg-yellow-50 border-yellow-200 text-yellow-800"
        >
          <AlertCircle className="h-4 w-4 mr-2" />
          Diagnostics
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Diagnostics</SheetTitle>
          <SheetDescription>
            Client-side error tracking and debugging information
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-600">
              Last {errors.length} errors
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={handleCopyDebugBundle}
            >
              <Copy className="h-4 w-4 mr-2" />
              Copy Debug Bundle
            </Button>
          </div>

          {errors.length === 0 ? (
            <Card className="border-green-200 bg-green-50/30">
              <CardContent className="p-4 text-center">
                <CheckCircle2 className="h-8 w-8 text-green-600 mx-auto mb-2" />
                <p className="text-sm text-green-800">No errors recorded</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto">
              {errors.map((error) => (
                <Card key={error.id} className="border-red-200 bg-red-50/30">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <Badge variant="destructive" className="text-xs">
                        Error
                      </Badge>
                      <span className="text-xs text-slate-500">
                        {new Date(error.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 mb-1">
                      {error.message}
                    </p>
                    {error.requestId && (
                      <p className="text-xs text-slate-600 mb-1">
                        Request ID: {error.requestId}
                      </p>
                    )}
                    {error.url && (
                      <p className="text-xs text-slate-500 truncate">
                        {error.url}
                      </p>
                    )}
                    {error.stack && (
                      <details className="mt-2">
                        <summary className="text-xs text-slate-600 cursor-pointer">
                          Stack trace
                        </summary>
                        <pre className="text-xs text-slate-700 mt-1 p-2 bg-slate-100 rounded overflow-x-auto">
                          {error.stack}
                        </pre>
                      </details>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
