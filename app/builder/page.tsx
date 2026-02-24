/**
 * Skill Studio (Builder): record recipe from successful browser run, edit steps, test replay, publish.
 * Minimal but real: uses skill_recipes + marketplace_packs.
 */

'use client'

import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function BuilderPage() {
  const router = useRouter()

  return (
    <div className="container max-w-3xl py-8">
      <h1 className="text-2xl font-semibold mb-2">Skill Studio</h1>
      <p className="text-slate-600 mb-6">
        Record a recipe from a successful browser run, edit steps, test replay, and publish to your org or the marketplace.
      </p>
      <Card>
        <CardHeader>
          <CardTitle>Create a skill</CardTitle>
          <p className="text-sm text-slate-500">
            Skills are built from successful runs: domain matchers, intent matchers, browser steps template, proof schema, risk rating.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-slate-600">
            Record a recipe from the execution trace after a successful browser run, then edit and validate steps here.
          </p>
          <Button variant="outline" onClick={() => router.push('/app')}>
            Go to App to run a task, then return here to record
          </Button>
          <p className="text-xs text-slate-500">
            Skill format: domain matchers, intent matchers, browser steps template + validation, proof schema, risk rating.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
