/**
 * Durable introspection requests (DB). Create, fulfill, expire.
 */

export interface CreateRequestParams {
  userId: string
  url?: string
  runId?: string
  taskId?: string
}

const EXPIRY_MINUTES = 5

export async function createIntrospectionRequest(params: CreateRequestParams): Promise<string> {
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  const expiresAt = new Date(Date.now() + EXPIRY_MINUTES * 60 * 1000).toISOString()
  const { data, error } = await supabase
    .from('browser_introspection_requests')
    .insert({
      user_id: params.userId,
      url: params.url ?? null,
      run_id: params.runId ?? null,
      task_id: params.taskId ?? null,
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('id')
    .single()
  if (error) throw new Error(`createIntrospectionRequest: ${error.message}`)
  return data.id
}

export async function markFulfilled(requestId: string): Promise<void> {
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  await supabase
    .from('browser_introspection_requests')
    .update({ status: 'fulfilled', fulfilled_at: new Date().toISOString() })
    .eq('id', requestId)
}

export async function markExpired(requestId: string): Promise<void> {
  const { createClient } = await import('@/lib/supabase/server')
  const supabase = await createClient()
  await supabase
    .from('browser_introspection_requests')
    .update({ status: 'expired' })
    .eq('id', requestId)
}
