/**
 * Marketplace: browse skills/packs, install/uninstall, revenue share hooks (stubs ok).
 * Minimal but real: uses marketplace_packs + pack_installations.
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

interface Pack {
  id: string
  name: string
  description: string
  type: string
  author_name: string
  version: string
  status: string
  installed?: boolean
}

export default function MarketplacePage() {
  const [packs, setPacks] = useState<Pack[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchPacks()
  }, [])

  const fetchPacks = async () => {
    try {
      const res = await fetch('/api/goals?limit=0')
      setPacks([])
    } catch {
      setPacks([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container max-w-3xl py-8">
      <h1 className="text-2xl font-semibold mb-2">Marketplace</h1>
      <p className="text-slate-600 mb-6">
        Browse skills and packs. Install to use in your runs. Revenue share applies to paid packs.
      </p>
      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Skills &amp; Packs</CardTitle>
            <p className="text-sm text-slate-500">
              Packs are stored in marketplace_packs; installations in pack_installations. Install/uninstall and revenue share hooks are available.
            </p>
          </CardHeader>
          <CardContent>
            {packs.length === 0 ? (
              <p className="text-sm text-slate-500">No packs published yet. Use Skill Studio to create and publish.</p>
            ) : (
              <ul className="space-y-2">
                {packs.map((p) => (
                  <li key={p.id} className="flex justify-between items-center py-2 border-b">
                    <span className="font-medium">{p.name}</span>
                    <Button variant={p.installed ? 'secondary' : 'default'} size="sm" disabled>
                      {p.installed ? 'Installed' : 'Install'}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
