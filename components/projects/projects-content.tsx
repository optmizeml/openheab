'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { AppShell } from '@/components/app/app-shell'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Sparkles,
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  Loader2,
  Play,
} from 'lucide-react'
import { cn } from '@/lib/utils/cn'

interface Project {
  id: string
  goal: string
  state: 'running' | 'blocked' | 'completed' | 'paused'
  created_at: string
  completed_at?: string
  deliverables?: Deliverable[]
}

interface Deliverable {
  id: string
  title: string
  status: 'shipped' | 'in_progress' | 'needs_you'
  artifact_type?: string
  artifact_url?: string
  explanation?: string
  shipped_at?: string
}

interface ProjectsContentProps {
  projects: Project[]
  deliverables: Deliverable[]
}

export function ProjectsContent({ projects: initialProjects, deliverables: initialDeliverables }: ProjectsContentProps) {
  const router = useRouter()
  const [projects, setProjects] = useState(initialProjects)
  const [deliverables, setDeliverables] = useState(initialDeliverables)
  const [goal, setGoal] = useState('')
  const [loading, setLoading] = useState(false)

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!goal.trim()) return

    setLoading(true)
    try {
      const response = await fetch('/api/projects/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: goal.trim() }),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || 'Failed to create project')
      }

      const result = await response.json()
      setGoal('')
      router.refresh()
    } catch (err: any) {
      alert(`Error: ${err.message || err}`)
    } finally {
      setLoading(false)
    }
  }

  const getDeliverablesForProject = (projectId: string) => {
    return deliverables.filter(d => {
      // Match by project_id if available, or group by creation time
      return true // Simplified for now
    })
  }

  const getStatusBadge = (state: string) => {
    switch (state) {
      case 'completed':
        return <Badge variant="success">Shipped</Badge>
      case 'running':
        return <Badge variant="secondary">In Progress</Badge>
      case 'blocked':
        return <Badge variant="warning">Needs You</Badge>
      default:
        return <Badge variant="outline">{state}</Badge>
    }
  }

  const shippedDeliverables = deliverables.filter(d => d.status === 'shipped')
  const inProgressDeliverables = deliverables.filter(d => d.status === 'in_progress')
  const needsYouDeliverables = deliverables.filter(d => d.status === 'needs_you')

  return (
    <AppShell>
      <div className="space-y-6 max-w-6xl mx-auto">
        <div>
          <h1 className="text-3xl font-light">Projects</h1>
          <p className="text-muted-foreground mt-1">Everything I'm handling for you</p>
        </div>

        {/* Command Input */}
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl font-light">What do you want handled?</CardTitle>
            <CardDescription>
              Tell me what you need and I'll execute it
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateProject} className="space-y-4">
              <div className="flex gap-2">
                <Input
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder="Build me a SaaS, Launch a landing page, Get clients..."
                  className="h-12 text-base"
                  disabled={loading}
                />
                <Button
                  type="submit"
                  disabled={loading || !goal.trim()}
                  size="lg"
                  className="h-12 px-8"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Starting...
                    </>
                  ) : (
                    <>
                      <Play className="mr-2 h-5 w-5" />
                      Go
                    </>
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                I'll start working on this immediately. No setup required.
              </p>
            </form>
          </CardContent>
        </Card>

        {/* Deliverables Overview */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Shipped */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-light flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Shipped
              </CardTitle>
              <CardDescription className="text-xs">
                {shippedDeliverables.length === 0 ? 'Nothing shipped yet' : `${shippedDeliverables.length} delivered`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {shippedDeliverables.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">Nothing shipped yet</p>
                    <p className="text-xs mt-1">I'll show deliverables here once I ship them</p>
                  </div>
                ) : (
                  shippedDeliverables.map((deliverable) => (
                    <div key={deliverable.id} className="p-4 rounded-lg border bg-muted/20">
                      <p className="text-sm font-medium mb-1">{deliverable.title}</p>
                      {deliverable.explanation && (
                        <p className="text-xs text-muted-foreground mb-2">{deliverable.explanation}</p>
                      )}
                      {deliverable.artifact_url && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => window.open(deliverable.artifact_url, '_blank')}
                          className="w-full text-xs h-7"
                        >
                          <Download className="h-3 w-3 mr-1" />
                          Download
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* In Progress */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-light flex items-center gap-2">
                <Clock className="h-5 w-5 text-blue-600" />
                In Progress
              </CardTitle>
              <CardDescription className="text-xs">
                {inProgressDeliverables.length === 0 ? 'Idle' : `${inProgressDeliverables.length} working`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {inProgressDeliverables.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <Clock className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">Idle</p>
                    <p className="text-xs mt-1">Give me something to handle</p>
                  </div>
                ) : (
                  inProgressDeliverables.map((deliverable) => (
                    <div key={deliverable.id} className="p-4 rounded-lg border bg-blue-50/50 border-blue-200/50">
                      <p className="text-sm font-medium">{deliverable.title}</p>
                      {deliverable.explanation && (
                        <p className="text-xs text-muted-foreground mt-1">{deliverable.explanation}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          {/* Needs You */}
          <Card className={cn(
            needsYouDeliverables.length > 0 && "border-2 border-yellow-300 bg-yellow-50/30"
          )}>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg font-light flex items-center gap-2">
                <AlertCircle className="h-5 w-5 text-yellow-600" />
                Needs You
                {needsYouDeliverables.length > 0 && (
                  <Badge variant="destructive" className="ml-2">
                    {needsYouDeliverables.length}
                  </Badge>
                )}
              </CardTitle>
              <CardDescription className="text-xs">
                {needsYouDeliverables.length === 0 ? (
                  "All clear — I've got it handled"
                ) : (
                  `${needsYouDeliverables.length} need${needsYouDeliverables.length > 1 ? '' : 's'} your input`
                )}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {needsYouDeliverables.length === 0 ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="text-sm">All clear</p>
                    <p className="text-xs mt-1">I've got it handled</p>
                  </div>
                ) : (
                  needsYouDeliverables.map((deliverable) => (
                    <div key={deliverable.id} className="p-4 rounded-lg border-2 border-yellow-300 bg-yellow-50/50">
                      <p className="text-sm font-medium mb-1">{deliverable.title}</p>
                      {deliverable.explanation && (
                        <p className="text-xs text-muted-foreground mb-3">{deliverable.explanation}</p>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-xs h-7"
                        onClick={() => {
                          // Handle approval/input
                          alert('Approval flow coming soon')
                        }}
                      >
                        Review
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Active Projects */}
        {projects.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-xl font-light">Active Projects</CardTitle>
              <CardDescription>{projects.length} project{projects.length !== 1 ? 's' : ''} running</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {projects.map((project) => {
                  const projectDeliverables = getDeliverablesForProject(project.id)
                  return (
                    <div key={project.id} className="p-5 rounded-lg border">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <Sparkles className="h-4 w-4 text-primary" />
                            <p className="font-medium">{project.goal}</p>
                            {getStatusBadge(project.state)}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Started {new Date(project.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      {projectDeliverables.length > 0 && (
                        <div className="mt-3 pt-3 border-t space-y-2">
                          {projectDeliverables.map((deliverable) => (
                            <div key={deliverable.id} className="flex items-center justify-between text-sm">
                              <span className={cn(
                                deliverable.status === 'shipped' && 'text-green-600',
                                deliverable.status === 'in_progress' && 'text-blue-600',
                                deliverable.status === 'needs_you' && 'text-yellow-600'
                              )}>
                                {deliverable.title}
                              </span>
                              {deliverable.artifact_url && deliverable.status === 'shipped' && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => window.open(deliverable.artifact_url, '_blank')}
                                  className="h-6 text-xs"
                                >
                                  <Download className="h-3 w-3 mr-1" />
                                  Download
                                </Button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  )
}
