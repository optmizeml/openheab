/**
 * Memory Inline Editor
 * 
 * PHASE C3: Inline editing/deletion of preferences
 * 
 * Shows remembered preferences in chat and allows inline editing
 */

'use client'

import { useState } from 'react'
import { Edit, X, Check, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

export interface MemoryItem {
  key: string
  label: string
  value: string
  editable: boolean
  deletable: boolean
}

interface MemoryInlineEditorProps {
  memories: MemoryItem[]
  onUpdate: (key: string, value: string) => Promise<void>
  onDelete: (key: string) => Promise<void>
  className?: string
}

export function MemoryInlineEditor({ 
  memories, 
  onUpdate, 
  onDelete,
  className = '' 
}: MemoryInlineEditorProps) {
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  if (memories.length === 0) {
    return null
  }

  const handleStartEdit = (memory: MemoryItem) => {
    setEditingKey(memory.key)
    setEditValue(memory.value)
  }

  const handleSave = async (key: string) => {
    setIsSaving(true)
    try {
      await onUpdate(key, editValue)
      setEditingKey(null)
      setEditValue('')
    } catch (error) {
      console.error('Failed to update memory:', error)
    } finally {
      setIsSaving(false)
    }
  }

  const handleCancel = () => {
    setEditingKey(null)
    setEditValue('')
  }

  const handleDelete = async (key: string) => {
    if (confirm('Forget this preference?')) {
      try {
        await onDelete(key)
      } catch (error) {
        console.error('Failed to delete memory:', error)
      }
    }
  }

  return (
    <div className={`space-y-2 ${className}`}>
      {memories.map((memory) => (
        <div
          key={memory.key}
          className="flex items-center gap-2 p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-sm"
        >
          {editingKey === memory.key ? (
            <>
              <input
                type="text"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                className="flex-1 px-2 py-1 text-sm border border-blue-300 dark:border-blue-700 rounded"
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSave(memory.key)
                  } else if (e.key === 'Escape') {
                    handleCancel()
                  }
                }}
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => handleSave(memory.key)}
                disabled={isSaving}
                className="h-7 w-7 p-0"
              >
                <Check className="w-4 h-4 text-green-600" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCancel}
                className="h-7 w-7 p-0"
              >
                <X className="w-4 h-4 text-gray-500" />
              </Button>
            </>
          ) : (
            <>
              <span className="flex-1 text-gray-700 dark:text-gray-300">
                <span className="font-medium">{memory.label}:</span> {memory.value}
              </span>
              {memory.editable && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleStartEdit(memory)}
                  className="h-7 w-7 p-0"
                  title="Edit"
                >
                  <Edit className="w-3 h-3 text-gray-500 hover:text-blue-600" />
                </Button>
              )}
              {memory.deletable && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleDelete(memory.key)}
                  className="h-7 w-7 p-0"
                  title="Forget"
                >
                  <Trash2 className="w-3 h-3 text-gray-500 hover:text-red-600" />
                </Button>
              )}
            </>
          )}
        </div>
      ))}
    </div>
  )
}
