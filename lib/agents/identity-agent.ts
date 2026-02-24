import { BaseAgent, AgentContext } from './base'
import type { IdentityProfile } from '@/types/database'

export class IdentityAgent extends BaseAgent {
  getName(): string {
    return 'IdentityAgent'
  }

  async getIdentityProfile(): Promise<IdentityProfile | null> {
    const { data, error } = await this.supabase
      .from('identity_profiles')
      .select('*')
      .eq('user_id', this.context.userId)
      .single()

    if (error || !data) {
      return null
    }

    return data as IdentityProfile
  }

  async updateIdentityProfile(updates: Partial<IdentityProfile>): Promise<IdentityProfile> {
    const { data, error } = await this.supabase
      .from('identity_profiles')
      .update(updates)
      .eq('user_id', this.context.userId)
      .select()
      .single()

    if (error || !data) {
      throw new Error(`Failed to update identity profile: ${error?.message}`)
    }

    await this.logAction(
      'identity_updated',
      `Identity profile updated: ${Object.keys(updates).join(', ')}`,
      { updates }
    )

    return data as IdentityProfile
  }

  async createIdentityProfile(profile: Omit<IdentityProfile, 'id' | 'user_id' | 'created_at' | 'updated_at'>): Promise<IdentityProfile> {
    const { data, error } = await this.supabase
      .from('identity_profiles')
      .insert({
        ...profile,
        user_id: this.context.userId,
      })
      .select()
      .single()

    if (error || !data) {
      throw new Error(`Failed to create identity profile: ${error?.message}`)
    }

    await this.logAction(
      'identity_created',
      'New identity profile created during onboarding'
    )

    return data as IdentityProfile
  }
}
