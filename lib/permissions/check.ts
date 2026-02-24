// Server-side permission checking
import { createServiceClient } from '@/lib/supabase/service'

export type PermissionLevel = 'draft_only' | 'approval' | 'auto' | 'forbidden'

export interface PermissionCheckResult {
  allowed: boolean
  level: PermissionLevel
  requiresApproval: boolean
}

export async function checkPermission(
  userId: string,
  actionType: string
): Promise<PermissionCheckResult> {
  const supabase = createServiceClient()

  const { data: permission } = await supabase
    .from('permissions')
    .select('permission_level')
    .eq('user_id', userId)
    .eq('action_type', actionType)
    .single()

  const level: PermissionLevel = permission?.permission_level || 'approval'

  return {
    allowed: level !== 'forbidden',
    level,
    requiresApproval: level === 'approval' || level === 'draft_only',
  }
}

export async function requirePermission(
  userId: string,
  actionType: string,
  requiredLevel: PermissionLevel[] = ['auto', 'approval']
): Promise<PermissionCheckResult> {
  const check = await checkPermission(userId, actionType)

  if (!check.allowed) {
    throw new Error(`Action ${actionType} is forbidden for user`)
  }

  if (!requiredLevel.includes(check.level)) {
    throw new Error(
      `Action ${actionType} requires permission level ${requiredLevel.join(' or ')}, but user has ${check.level}`
    )
  }

  return check
}
