'use client'

import { useState } from 'react'
import { AppShell } from '@/components/app/app-shell'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Activity,
  Filter,
  ChevronDown,
  ChevronUp,
  Calendar,
  User,
  Info,
} from 'lucide-react'
import type { AgentAction } from '@/types/database'
import { cn } from '@/lib/utils/cn'

interface ActionsContentProps {
  actions: AgentAction[]
}

export function ActionsContent({ actions: initialActions }: ActionsContentProps) {
  const [actions] = useState(initialActions)
  const [filter, setFilter] = useState<string>('all')
  const [expandedActions, setExpandedActions] = useState<Set<string>>(new Set())

  const filteredActions = filter === 'all'
    ? actions
    : actions.filter(a => a.agent_name === filter || a.action_type === filter)

  const uniqueAgents = Array.from(new Set(actions.map(a => a.agent_name)))

  const toggleExpand = (actionId: string) => {
    const newExpanded = new Set(expandedActions)
    if (newExpanded.has(actionId)) {
      newExpanded.delete(actionId)
    } else {
      newExpanded.add(actionId)
    }
    setExpandedActions(newExpanded)
  }

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'success' | 'destructive' | 'warning' | 'secondary'> = {
      'completed': 'success',
      'approved': 'success',
      'needs_approval': 'warning',
      'pending_approval': 'warning',
      'rejected': 'destructive',
      'failed': 'destructive',
      'pending': 'secondary',
      'in_progress': 'secondary',
    }
    return variants[status] || 'secondary'
  }

  const getActionSummary = (action: AgentAction): string => {
    return action.user_visible_summary || action.explanation || `${action.agent_name}: ${action.action_type}`
  }

  const getActionWhy = (action: AgentAction): string => {
    return action.user_visible_why || action.explanation || 'I handled this automatically based on your preferences'
  }

  return (
    <AppShell>
      <div className="space-y-6 max-w-6xl mx-auto">
        <div>
          <h1 className="text-3xl font-light">Activity</h1>
          <p className="text-muted-foreground mt-1">Everything I've handled for you</p>
        </div>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <CardTitle>All Actions</CardTitle>
                <CardDescription>
                  {filteredActions.length} action{filteredActions.length !== 1 ? 's' : ''} found
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="filter" className="sr-only">Filter</Label>
                <div className="relative">
                  <Filter className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <select
                    id="filter"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="pl-9 pr-4 h-10 rounded-md border border-input bg-background text-sm"
                  >
                    <option value="all">All Actions</option>
                    {uniqueAgents.map(agent => (
                      <option key={agent} value={agent}>{agent}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filteredActions.length === 0 ? (
              <div className="text-center py-16">
                <Activity className="h-16 w-16 mx-auto mb-4 text-muted-foreground opacity-30" />
                <p className="text-muted-foreground text-lg mb-2">No actions yet</p>
                <p className="text-sm text-muted-foreground">
                  I'll show you everything I handle here once I start working
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredActions.map((action) => {
                  const isExpanded = expandedActions.has(action.id)
                  const hasDetails = action.input_data || action.output_data

                  return (
                    <div key={action.id} className="p-5 rounded-lg border hover:bg-muted/50 transition-colors">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 space-y-3">
                          <div className="flex items-center gap-3 flex-wrap">
                            <Badge variant="outline" className="gap-1.5">
                              <User className="h-3 w-3" />
                              {action.agent_name}
                            </Badge>
                            <span className="text-sm text-muted-foreground">{action.action_type}</span>
                            <Badge variant={getStatusBadge(action.status)}>
                              {action.status}
                            </Badge>
                          </div>
                          
                          <div>
                            <p className="font-medium text-base mb-1">{getActionSummary(action)}</p>
                            <p className="text-sm text-muted-foreground">{getActionWhy(action)}</p>
                          </div>

                          <div className="flex items-center gap-4 text-xs text-muted-foreground">
                            <div className="flex items-center gap-1.5">
                              <Calendar className="h-3 w-3" />
                              {new Date(action.created_at).toLocaleString()}
                            </div>
                          </div>

                          {isExpanded && hasDetails && (
                            <div className="mt-4 pt-4 border-t space-y-3">
                              {action.input_data && (
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <Info className="h-4 w-4 text-muted-foreground" />
                                    <p className="text-xs font-medium text-muted-foreground">What I saw</p>
                                  </div>
                                  <pre className="text-xs p-3 rounded-md bg-muted overflow-auto max-h-48 border">
                                    {JSON.stringify(action.input_data, null, 2)}
                                  </pre>
                                </div>
                              )}
                              {action.output_data && (
                                <div>
                                  <div className="flex items-center gap-2 mb-2">
                                    <Info className="h-4 w-4 text-muted-foreground" />
                                    <p className="text-xs font-medium text-muted-foreground">What I did</p>
                                  </div>
                                  <pre className="text-xs p-3 rounded-md bg-muted overflow-auto max-h-48 border">
                                    {JSON.stringify(action.output_data, null, 2)}
                                  </pre>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {hasDetails && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => toggleExpand(action.id)}
                            className="shrink-0"
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}
