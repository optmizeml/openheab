'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Mail, Building2, User, Globe, FileText, Upload, Sparkles } from 'lucide-react'

interface Lead {
  id: string
  email: string
  name?: string
  company?: string
  role?: string
  website?: string
  source: 'csv' | 'paste' | 'auto' | 'api'
  status: 'new' | 'contacted' | 'replied' | 'qualified' | 'ignored'
  createdAt: string
}

interface LeadsPanelProps {
  goalId: string
}

export function LeadsPanel({ goalId }: LeadsPanelProps) {
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => {
    fetchLeads()
    const interval = setInterval(fetchLeads, 5000) // Poll every 5 seconds
    return () => clearInterval(interval)
  }, [goalId])

  async function fetchLeads() {
    try {
      const response = await fetch(`/api/goals/${goalId}/leads`)
      if (response.ok) {
        const data = await response.json()
        setLeads(data.leads || [])
      }
      setLoading(false)
    } catch (error) {
      console.error('Error fetching leads:', error)
      setLoading(false)
    }
  }

  const getSourceIcon = (source: string) => {
    switch (source) {
      case 'csv':
        return <Upload className="h-3 w-3" />
      case 'paste':
        return <FileText className="h-3 w-3" />
      case 'auto':
        return <Sparkles className="h-3 w-3" />
      default:
        return <Mail className="h-3 w-3" />
    }
  }

  const getSourceColor = (source: string) => {
    switch (source) {
      case 'csv':
        return 'bg-blue-100 text-blue-700'
      case 'paste':
        return 'bg-purple-100 text-purple-700'
      case 'auto':
        return 'bg-green-100 text-green-700'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'new':
        return 'bg-slate-100 text-slate-700'
      case 'contacted':
        return 'bg-blue-100 text-blue-700'
      case 'replied':
        return 'bg-yellow-100 text-yellow-700'
      case 'qualified':
        return 'bg-green-100 text-green-700'
      case 'ignored':
        return 'bg-red-100 text-red-700'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

  const statusCounts = leads.reduce((acc, lead) => {
    acc[lead.status] = (acc[lead.status] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  if (loading && leads.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-light">Leads</CardTitle>
          <CardDescription>Loading leads...</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  if (leads.length === 0) {
    return null
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl font-light flex items-center gap-2">
              <Mail className="h-5 w-5" /> Leads
            </CardTitle>
            <CardDescription>
              {leads.length} total • {statusCounts.new || 0} new • {statusCounts.contacted || 0} contacted
            </CardDescription>
          </div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-sm text-slate-600 hover:text-slate-900"
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        </div>
      </CardHeader>
      {expanded && (
        <CardContent>
          <div className="space-y-3 max-h-[400px] overflow-y-auto">
            {leads.map((lead) => (
              <div
                key={lead.id}
                className="p-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <Mail className="h-4 w-4 text-slate-400 flex-shrink-0" />
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {lead.email}
                      </span>
                      <Badge className={`text-xs ${getSourceColor(lead.source)}`}>
                        <span className="mr-1">{getSourceIcon(lead.source)}</span>
                        {lead.source}
                      </Badge>
                      <Badge className={`text-xs ${getStatusColor(lead.status)}`}>
                        {lead.status}
                      </Badge>
                    </div>
                    <div className="space-y-1 text-xs text-slate-600">
                      {lead.name && (
                        <div className="flex items-center gap-1">
                          <User className="h-3 w-3" />
                          <span>{lead.name}</span>
                        </div>
                      )}
                      {lead.company && (
                        <div className="flex items-center gap-1">
                          <Building2 className="h-3 w-3" />
                          <span>{lead.company}</span>
                        </div>
                      )}
                      {lead.role && (
                        <div className="text-slate-500">{lead.role}</div>
                      )}
                      {lead.website && (
                        <div className="flex items-center gap-1">
                          <Globe className="h-3 w-3" />
                          <a
                            href={lead.website}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 hover:underline truncate"
                          >
                            {lead.website}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  )
}
