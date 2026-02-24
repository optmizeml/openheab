/**
 * Autonomy Selector
 * 
 * PHASE 4: User-facing simple control
 * "Just answer" / "Make a plan" / "Do it with me" / "Do it for me"
 * Default: "Just answer"
 */

'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { MessageSquare, ListChecks, UserCheck, Zap } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type AutonomyLevel = 'just_answer' | 'make_plan' | 'do_with_me' | 'do_for_me'

interface AutonomySelectorProps {
  userId: string
  value?: AutonomyLevel
  onChange?: (level: AutonomyLevel) => void
  className?: string
}

const autonomyOptions: Array<{
  value: AutonomyLevel
  label: string
  description: string
  icon: React.ReactNode
}> = [
  {
    value: 'just_answer',
    label: 'Just answer',
    description: 'Generate content only',
    icon: <MessageSquare className="h-4 w-4" />,
  },
  {
    value: 'make_plan',
    label: 'Make a plan',
    description: 'Create a plan without executing',
    icon: <ListChecks className="h-4 w-4" />,
  },
  {
    value: 'do_with_me',
    label: 'Do it with me',
    description: 'Execute with approval for each step',
    icon: <UserCheck className="h-4 w-4" />,
  },
  {
    value: 'do_for_me',
    label: 'Do it for me',
    description: 'Execute automatically',
    icon: <Zap className="h-4 w-4" />,
  },
]

export function AutonomySelector({
  userId,
  value = 'just_answer',
  onChange,
  className = '',
}: AutonomySelectorProps) {
  const [selected, setSelected] = useState<AutonomyLevel>(value)

  useEffect(() => {
    // Load saved preference
    const saved = localStorage.getItem(`autonomy_${userId}`)
    if (saved && ['just_answer', 'make_plan', 'do_with_me', 'do_for_me'].includes(saved)) {
      setSelected(saved as AutonomyLevel)
      onChange?.(saved as AutonomyLevel)
    }
  }, [userId, onChange])

  const handleChange = (newValue: AutonomyLevel) => {
    setSelected(newValue)
    localStorage.setItem(`autonomy_${userId}`, newValue)
    onChange?.(newValue)
  }

  const currentOption = autonomyOptions.find(opt => opt.value === selected) || autonomyOptions[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={`h-8 text-xs gap-1.5 ${className}`}
        >
          {currentOption.icon}
          {currentOption.label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {autonomyOptions.map((option) => (
          <DropdownMenuItem
            key={option.value}
            onClick={() => handleChange(option.value)}
            className="flex items-start gap-2 cursor-pointer"
          >
            <div className="mt-0.5">{option.icon}</div>
            <div className="flex-1">
              <div className="font-medium text-sm">{option.label}</div>
              <div className="text-xs text-slate-500">{option.description}</div>
            </div>
            {selected === option.value && (
              <div className="h-2 w-2 rounded-full bg-indigo-600 mt-1.5" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
