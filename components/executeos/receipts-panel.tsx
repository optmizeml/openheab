/**
 * Receipts Panel
 * Proof of what was completed - execution receipts
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Copy, Check, Download, Mail, CheckCircle2, FileText, Calendar } from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface Deliverable {
  id: string
  type: string
  title: string
  content_json?: any
  content_text?: string
  created_at: string
  status: string
}

interface ReceiptsPanelProps {
  goalId: string
  initialDeliverables: Deliverable[]
}

export function ReceiptsPanel({ goalId, initialDeliverables }: ReceiptsPanelProps) {
  const [deliverables, setDeliverables] = useState(initialDeliverables)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    // Poll for new deliverables
    const interval = setInterval(async () => {
      try {
        const response = await fetch(`/api/goals/${goalId}/deliverables`)
        if (response.ok) {
          const data = await response.json()
          setDeliverables(data.deliverables || [])
        }
      } catch (error) {
        // Ignore polling errors
      }
    }, 5000)

    return () => clearInterval(interval)
  }, [goalId])

  const handleCopy = async (content: string, id: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    } catch (error) {
      // Fallback for older browsers
      const textArea = document.createElement('textarea')
      textArea.value = content
      document.body.appendChild(textArea)
      textArea.select()
      document.execCommand('copy')
      document.body.removeChild(textArea)
      setCopiedId(id)
      setTimeout(() => setCopiedId(null), 2000)
    }
  }

  const handleDownload = (title: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${title.replace(/[^a-z0-9]/gi, '_')}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const getIcon = (type: string) => {
    if (type.includes('email') || type.includes('message')) {
      return <Mail className="h-4 w-4" />
    }
    if (type.includes('call') || type.includes('calendar')) {
      return <Calendar className="h-4 w-4" />
    }
    return <FileText className="h-4 w-4" />
  }

  const getContent = (deliverable: Deliverable): string => {
    if (deliverable.content_text) {
      return deliverable.content_text
    }
    if (deliverable.content_json) {
      if (typeof deliverable.content_json === 'string') {
        return deliverable.content_json
      }
      return JSON.stringify(deliverable.content_json, null, 2)
    }
    return deliverable.title
  }

  if (deliverables.length === 0) {
    return (
      <div className="text-center py-8 text-slate-500">
        <p className="text-sm">No receipts yet. Completed actions will appear here.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {deliverables.map((deliverable) => {
        const content = getContent(deliverable)
        const isCopied = copiedId === deliverable.id

        return (
          <Card key={deliverable.id} className="border-slate-200">
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  {getIcon(deliverable.type)}
                  <h4 className="text-sm font-semibold text-slate-900 truncate">
                    {deliverable.title}
                  </h4>
                </div>
                {deliverable.status === 'completed' && (
                  <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200 text-xs">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Done
                  </Badge>
                )}
              </div>

              <div className="flex items-center gap-2 mt-3">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(content, deliverable.id)}
                  className="h-7 text-xs flex-1"
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3 w-3 mr-1" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 mr-1" />
                      Copy
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownload(deliverable.title, content)}
                  className="h-7 text-xs"
                >
                  <Download className="h-3 w-3" />
                </Button>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
