/**
 * PROOF PROPAGATION ADMIN — Internal Admin View
 * 
 * Simple, factual view of proof propagation status.
 */

import { createClient } from '@/lib/supabase/server'
import { getAllAdapters } from '@/lib/proof-propagation/adapters/registry'

export const dynamic = 'force-dynamic'

export default async function ProofPropagationAdminPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return <div className="p-8">Unauthorized</div>
  }

  // Get user's organizations
  const { data: orgMembers } = await supabase
    .from('organization_members')
    .select('organization_id')
    .eq('user_id', user.id)

  const orgIds = orgMembers?.map((m) => m.organization_id) || []

  if (orgIds.length === 0) {
    return <div className="p-8">No organizations found</div>
  }

  // Get rules
  const { data: rules } = await supabase
    .from('proof_publication_rules')
    .select('*')
    .in('organization_id', orgIds)
    .order('created_at', { ascending: false })

  // Get last 50 publications
  const { data: publications } = await supabase
    .from('proof_publications')
    .select('*')
    .in('organization_id', orgIds)
    .order('created_at', { ascending: false })
    .limit(50)

  // Get failures
  const { data: failures } = await supabase
    .from('proof_publications')
    .select('*')
    .in('organization_id', orgIds)
    .eq('status', 'failed')
    .order('created_at', { ascending: false })
    .limit(20)

  // Get adapter status
  const adapters = getAllAdapters()
  const adapterStatus = adapters.map((adapter) => ({
    name: adapter.systemName,
    available: true,
  }))

  return (
    <div className="p-8 max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold mb-6">Proof Propagation Engine</h1>

      {/* Adapter Status */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Adapter Status</h2>
        <div className="border border-gray-200 rounded p-4">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left p-2">System</th>
                <th className="text-left p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {adapterStatus.map((adapter) => (
                <tr key={adapter.name} className="border-b">
                  <td className="p-2">{adapter.name}</td>
                  <td className="p-2">
                    <span className={adapter.available ? 'text-green-600' : 'text-red-600'}>
                      {adapter.available ? 'Available' : 'Unavailable'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rules */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Publication Rules ({rules?.length || 0})</h2>
        <div className="border border-gray-200 rounded p-4">
          {rules && rules.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2">System</th>
                  <th className="text-left p-2">Subject Types</th>
                  <th className="text-left p-2">Min Finality</th>
                  <th className="text-left p-2">Publication Type</th>
                  <th className="text-left p-2">Enabled</th>
                </tr>
              </thead>
              <tbody>
                {rules.map((rule: any) => (
                  <tr key={rule.id} className="border-b">
                    <td className="p-2">{rule.system_name}</td>
                    <td className="p-2">
                      {(rule.match_subject_types as string[])?.join(', ') || 'any'}
                    </td>
                    <td className="p-2">{rule.min_finality}</td>
                    <td className="p-2">{rule.publication_type}</td>
                    <td className="p-2">{rule.enabled ? 'Yes' : 'No'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-gray-600">No rules configured</p>
          )}
        </div>
      </section>

      {/* Recent Publications */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Recent Publications (Last 50)</h2>
        <div className="border border-gray-200 rounded p-4">
          {publications && publications.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2">System</th>
                  <th className="text-left p-2">Target</th>
                  <th className="text-left p-2">Event ID</th>
                  <th className="text-left p-2">Status</th>
                  <th className="text-left p-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {publications.map((pub: any) => (
                  <tr key={pub.id} className="border-b">
                    <td className="p-2">{pub.system_name}</td>
                    <td className="p-2 font-mono text-xs">{pub.target_fingerprint.slice(0, 20)}...</td>
                    <td className="p-2 font-mono text-xs">{pub.execution_event_id}</td>
                    <td className="p-2">
                      <span
                        className={
                          pub.status === 'sent'
                            ? 'text-green-600'
                            : pub.status === 'failed'
                              ? 'text-red-600'
                              : 'text-yellow-600'
                        }
                      >
                        {pub.status}
                      </span>
                    </td>
                    <td className="p-2 text-xs">{new Date(pub.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-gray-600">No publications yet</p>
          )}
        </div>
      </section>

      {/* Failures */}
      <section className="mb-8">
        <h2 className="text-xl font-semibold mb-4">Recent Failures ({failures?.length || 0})</h2>
        <div className="border border-gray-200 rounded p-4">
          {failures && failures.length > 0 ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-2">System</th>
                  <th className="text-left p-2">Event ID</th>
                  <th className="text-left p-2">Error</th>
                  <th className="text-left p-2">Created</th>
                </tr>
              </thead>
              <tbody>
                {failures.map((failure: any) => (
                  <tr key={failure.id} className="border-b">
                    <td className="p-2">{failure.system_name}</td>
                    <td className="p-2 font-mono text-xs">{failure.execution_event_id}</td>
                    <td className="p-2 text-red-600 text-xs">{failure.last_error || 'Unknown error'}</td>
                    <td className="p-2 text-xs">{new Date(failure.created_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-gray-600">No failures</p>
          )}
        </div>
      </section>
    </div>
  )
}
