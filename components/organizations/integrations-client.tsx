'use client'

/**
 * PHASE 6: Integration Management UI
 */

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Key, Webhook, Trash2, Copy, Check, Plus, Clock } from 'lucide-react'

interface IntegrationsClientProps {
  organizationId: string
}

export function IntegrationsClient({ organizationId }: IntegrationsClientProps) {
  const [apiKeys, setApiKeys] = useState<any[]>([])
  const [webhooks, setWebhooks] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [newKeyName, setNewKeyName] = useState('')
  const [newWebhookUrl, setNewWebhookUrl] = useState('')
  const [newWebhookEvents, setNewWebhookEvents] = useState<string[]>([])
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [newKey, setNewKey] = useState<string | null>(null)

  useEffect(() => {
    loadData()
  }, [organizationId])

  const loadData = async () => {
    try {
      const [keysRes, webhooksRes] = await Promise.all([
        fetch(`/api/org/${organizationId}/integrations/keys`),
        fetch(`/api/org/${organizationId}/integrations/webhooks`),
      ])

      if (keysRes.ok) {
        const keysData = await keysRes.json()
        setApiKeys(keysData.apiKeys || [])
      }

      if (webhooksRes.ok) {
        const webhooksData = await webhooksRes.json()
        setWebhooks(webhooksData.endpoints || [])
      }
    } catch (error) {
      console.error('Failed to load integrations:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateKey = async () => {
    if (!newKeyName.trim()) return

    try {
      const res = await fetch(`/api/org/${organizationId}/integrations/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName }),
      })

      if (res.ok) {
        const data = await res.json()
        setNewKey(data.key)
        setNewKeyName('')
        loadData()
      }
    } catch (error) {
      console.error('Failed to create API key:', error)
    }
  }

  const handleRevokeKey = async (keyId: string) => {
    if (!confirm('Are you sure you want to revoke this API key?')) return

    try {
      const res = await fetch(`/api/org/${organizationId}/integrations/keys?apiKeyId=${keyId}`, {
        method: 'DELETE',
      })

      if (res.ok) {
        loadData()
      }
    } catch (error) {
      console.error('Failed to revoke API key:', error)
    }
  }

  const handleCreateWebhook = async () => {
    if (!newWebhookUrl.trim() || newWebhookEvents.length === 0) return

    try {
      const res = await fetch(`/api/org/${organizationId}/integrations/webhooks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: newWebhookUrl,
          eventTypes: newWebhookEvents,
        }),
      })

      if (res.ok) {
        const data = await res.json()
        alert(`Webhook created! Secret: ${data.secret}\n\nSave this secret - it won't be shown again.`)
        setNewWebhookUrl('')
        setNewWebhookEvents([])
        loadData()
      }
    } catch (error) {
      console.error('Failed to create webhook:', error)
    }
  }

  const copyToClipboard = async (text: string, id: string) => {
    await navigator.clipboard.writeText(text)
    setCopiedKey(id)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  if (loading) {
    return <div className="text-center py-12">Loading...</div>
  }

  return (
    <div className="space-y-6">
      {/* New API Key Display */}
      {newKey && (
        <Card className="border-emerald-200 bg-emerald-50">
          <CardHeader>
            <CardTitle className="text-emerald-900">API Key Created</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <p className="text-sm text-emerald-800">
                Save this key - it won't be shown again!
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 p-2 bg-white rounded border border-emerald-200 text-sm">
                  {newKey}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => copyToClipboard(newKey, 'new')}
                >
                  {copiedKey === 'new' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setNewKey(null)}
                className="w-full"
              >
                Done
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* API Keys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Key className="h-5 w-5" />
            API Keys
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="Key name (e.g., Production API)"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreateKey()}
            />
            <Button onClick={handleCreateKey}>
              <Plus className="h-4 w-4 mr-2" />
              Create Key
            </Button>
          </div>

          {apiKeys.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">
              No API keys yet. Create one to start integrating.
            </p>
          ) : (
            <div className="space-y-2">
              {apiKeys.map((key) => (
                <div
                  key={key.id}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-lg"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{key.name}</span>
                      {key.revokedAt ? (
                        <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                          Revoked
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                          Active
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Created {new Date(key.createdAt).toLocaleDateString()}
                      {key.lastUsedAt && (
                        <> • Last used {new Date(key.lastUsedAt).toLocaleDateString()}</>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {key.rateLimitPerMinute} req/min • {key.rateLimitPerHour} exec/hour
                    </div>
                  </div>
                  {!key.revokedAt && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleRevokeKey(key.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Webhooks */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Webhook className="h-5 w-5" />
            Webhook Endpoints
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Input
              placeholder="Webhook URL"
              value={newWebhookUrl}
              onChange={(e) => setNewWebhookUrl(e.target.value)}
            />
            <div className="space-y-2">
              <p className="text-sm text-slate-700">Event types:</p>
              {[
                'responsibility.completed',
                'responsibility.blocked',
                'responsibility.failed',
                'proof.generated',
              ].map((eventType) => (
                <label key={eventType} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={newWebhookEvents.includes(eventType)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setNewWebhookEvents([...newWebhookEvents, eventType])
                      } else {
                        setNewWebhookEvents(newWebhookEvents.filter(e => e !== eventType))
                      }
                    }}
                  />
                  <span className="text-sm">{eventType}</span>
                </label>
              ))}
            </div>
            <Button onClick={handleCreateWebhook}>
              <Plus className="h-4 w-4 mr-2" />
              Create Webhook
            </Button>
          </div>

          {webhooks.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-4">
              No webhook endpoints yet.
            </p>
          ) : (
            <div className="space-y-2">
              {webhooks.map((webhook) => (
                <div
                  key={webhook.id}
                  className="p-3 bg-slate-50 rounded-lg"
                >
                  <div className="flex items-center justify-between mb-2">
                    <code className="text-sm">{webhook.url}</code>
                    {webhook.active ? (
                      <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">
                        Active
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-slate-50 text-slate-700 border-slate-200">
                        Inactive
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-2">
                    {webhook.eventTypes.map((eventType: string) => (
                      <Badge key={eventType} variant="outline" className="text-xs">
                        {eventType}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
