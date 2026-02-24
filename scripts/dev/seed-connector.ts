/**
 * DEV HARNESS — Seed Connector
 * 
 * Seeds a fake active connection for local UI testing.
 * DEV ONLY — DO NOT USE IN PRODUCTION
 */

import { createClient } from '@/lib/supabase/server'
import { storeConnectorSecret } from '@/lib/execution-connectors/secrets'

async function seedConnector() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('This script is for development only')
  }

  const supabase = await createClient()
  const orgId = process.argv[2]
  const systemName = process.argv[3] || 'jira'

  if (!orgId) {
    console.error('Usage: tsx scripts/dev/seed-connector.ts <orgId> [systemName]')
    process.exit(1)
  }

  // Create fake connection
  const { data: connection, error } = await supabase
    .from('org_connections')
    .upsert(
      {
        organization_id: orgId,
        system_name: systemName,
        auth_type: 'oauth',
        status: 'active',
        scopes_json: ['read', 'write'],
        metadata: {
          baseUrl: process.env.JIRA_BASE_URL || 'https://test.atlassian.net',
        },
        updated_at: new Date().toISOString(),
        last_used_at: new Date().toISOString(),
      },
      {
        onConflict: 'organization_id,system_name',
      }
    )
    .select('id')
    .single()

  if (error || !connection) {
    console.error('Failed to create connection:', error)
    process.exit(1)
  }

  // Store fake token (dev only)
  const fakeToken = `fake-${systemName}-token-${Date.now()}`
  await storeConnectorSecret(connection.id, JSON.stringify({
    accessToken: fakeToken,
    refreshToken: `fake-refresh-${Date.now()}`,
    expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(), // 1 hour
  }), {
    organizationId: orgId,
    systemName: systemName as any,
    connectionId: connection.id,
  })

  console.log(`✅ Seeded ${systemName} connection for org ${orgId}`)
  console.log(`   Connection ID: ${connection.id}`)
  console.log(`   Fake token: ${fakeToken}`)
}

seedConnector().catch(console.error)
