// Idempotency helpers using request IDs and dedupe keys

export function generateRequestId(): string {
  return `req_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`
}

export function generateDedupeKey(
  userId: string,
  resourceType: string,
  externalId: string
): string {
  return `${userId}:${resourceType}:${externalId}`
}

export async function checkDuplicate(
  supabase: any,
  table: string,
  dedupeKey: string,
  dedupeField: string = 'external_id'
): Promise<boolean> {
  // Check if resource already exists using unique constraint
  // This is handled at the DB level with UNIQUE constraints, but we can also check here
  const { data } = await supabase
    .from(table)
    .select('id')
    .eq(dedupeField, dedupeKey)
    .single()

  return !!data
}
