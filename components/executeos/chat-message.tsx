'use client'

import { formatDistanceToNow } from 'date-fns'
import { MemoryInlineEditor } from './memory-inline-editor'
import { CheckCircle2, Clock, AlertCircle, Info, Sparkles, FileText } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Button } from '@/components/ui/button'
import { OperatorMessageDisplay } from './operator-message-display'

interface ChatMessageProps {
  message: {
    id: string
    type: 'user' | 'system' | 'confirmation' | 'progress' | 'receipt' | 'summary' | 'pause' | 'heartbeat'
    content: string
    timestamp: string
    data?: any
    goalId?: string
    mode?: 'THINK' | 'PREPARE' | 'EXECUTE' // PHASE 6: UI confirmation label
    memorySurfaces?: Array<{ // PHASE C3: Visible memory
      text: string
      key: string
      value: any
      editable: boolean
      deletable: boolean
    }>
  }
  onClarificationClick?: (value: string, explanation: string) => void
  onMemoryUpdate?: (key: string, value: string) => Promise<void> // PHASE C3
  onMemoryDelete?: (key: string) => Promise<void> // PHASE C3
}

export function ChatMessage({ message, onClarificationClick, onMemoryUpdate, onMemoryDelete }: ChatMessageProps) {
  const isUser = message.type === 'user'
  const clarificationOptions = message.data?.clarificationOptions || []
  
  // Mode labels removed - system jargon removed per product vision
  
  const getIcon = () => {
    switch (message.type) {
      case 'confirmation':
        return <CheckCircle2 className="h-4 w-4 text-blue-600" />
      case 'progress':
        return <Clock className="h-4 w-4 text-blue-600" />
      case 'receipt':
        return <FileText className="h-4 w-4 text-green-600" />
      case 'summary':
        return <Sparkles className="h-4 w-4 text-purple-600" />
      case 'pause':
        return <AlertCircle className="h-4 w-4 text-yellow-600" />
      case 'heartbeat':
        return <Info className="h-4 w-4 text-slate-400" />
      default:
        return null
    }
  }

  const getBgColor = () => {
    switch (message.type) {
      case 'user':
        return 'bg-blue-600 text-white'
      case 'confirmation':
        return 'bg-blue-50 text-blue-900 border border-blue-200'
      case 'progress':
        return 'bg-slate-50 text-slate-900 border border-slate-200'
      case 'receipt':
        return 'bg-green-50 text-green-900 border border-green-200'
      case 'summary':
        return 'bg-purple-50 text-purple-900 border border-purple-200'
      case 'pause':
        return 'bg-yellow-50 text-yellow-900 border border-yellow-200'
      case 'heartbeat':
        return 'bg-slate-50 text-slate-500 border border-slate-200'
      case 'system':
        return 'bg-red-50 text-red-900 border border-red-200'
      default:
        return 'bg-white text-slate-900 border border-slate-200'
    }
  }

  // RULE 1-7: Use operator message display if available
  if (message.data?.operatorMessage && !isUser) {
    return (
      <div className="flex gap-3 justify-start">
        <div className="flex-1">
          <OperatorMessageDisplay message={message.data.operatorMessage} />
          <p className={cn('text-xs mt-1 text-slate-500')}>
            {formatDistanceToNow(new Date(message.timestamp), { addSuffix: true })}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('flex gap-3', isUser ? 'justify-end' : 'justify-start')}>
      {!isUser && (
        <div className="flex-shrink-0 mt-1">
          {getIcon()}
        </div>
      )}
      <div className={cn('flex-1', isUser ? 'text-right' : '')}>
        <div className={cn('max-w-[80%] rounded-lg px-4 py-2', getBgColor())}>
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
        
        {/* Clarification Options (chips) */}
        {!isUser && clarificationOptions.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs text-slate-600 mb-2">Choose an option:</p>
            <div className="flex flex-wrap gap-2">
              {clarificationOptions.map((option: any, index: number) => (
                <Button
                  key={index}
                  variant="outline"
                  size="sm"
                  className="text-xs"
                  onClick={() => {
                    if (onClarificationClick) {
                      onClarificationClick(option.value, option.explanation)
                    }
                  }}
                >
                  {option.label}
                </Button>
              ))}
            </div>
            {clarificationOptions[0]?.explanation && (
              <p className="text-xs text-slate-500 mt-2 italic">
                {clarificationOptions[0].explanation}
              </p>
            )}
          </div>
        )}
        
        {/* PHASE C3: Memory Inline Editor */}
        {!isUser && message.memorySurfaces && message.memorySurfaces.length > 0 && onMemoryUpdate && onMemoryDelete && (
          <div className="mt-3">
            <MemoryInlineEditor
              memories={message.memorySurfaces.map(m => {
                // Extract a readable label from the text (e.g., "Using your preferred professional tone" -> "Tone")
                const keyLabels: Record<string, string> = {
                  tone: 'Tone',
                  audience: 'Audience',
                  brandVoice: 'Brand Voice',
                  icp: 'Ideal Customer',
                  calendarPreferences: 'Calendar Preferences',
                  workingHours: 'Working Hours',
                  doNotContact: 'Do Not Contact',
                }
                return {
                  key: m.key,
                  label: keyLabels[m.key] || m.key.charAt(0).toUpperCase() + m.key.slice(1),
                  value: typeof m.value === 'string' ? m.value : JSON.stringify(m.value),
                  editable: m.editable,
                  deletable: m.deletable,
                }
              })}
              onUpdate={onMemoryUpdate}
              onDelete={onMemoryDelete}
            />
          </div>
        )}
        
        <p className={cn('text-xs mt-1', isUser ? 'text-blue-100' : 'text-slate-500')}>
          {formatDistanceToNow(new Date(message.timestamp), { addSuffix: true })}
        </p>
        </div>
      </div>
      {isUser && (
        <div className="flex-shrink-0 mt-1">
          <div className="h-8 w-8 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-medium">
            You
          </div>
        </div>
      )}
    </div>
  )
}
