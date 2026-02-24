/**
 * Marketplace & Ecosystem
 * 
 * PHASE 12 — MARKETPLACE & ECOSYSTEM
 * 
 * Implement:
 * - Pack Builder (no-code)
 * - Connector marketplace
 * - Revenue share
 * - Verified vs community packs
 */

import { createClient } from '@/lib/supabase/server'
import { getOpenAIClient } from '@/lib/openai'

export type PackType = 'connector' | 'workflow' | 'template' | 'integration'
export type PackStatus = 'draft' | 'pending_review' | 'approved' | 'rejected' | 'published' | 'deprecated'
export type PackVerification = 'verified' | 'community' | 'unverified'

export interface Pack {
  id: string
  name: string
  description: string
  type: PackType
  authorId: string
  authorName: string
  version: string
  status: PackStatus
  verification: PackVerification
  category: string
  tags: string[]
  icon?: string
  documentation?: string
  code?: string // Pack definition/code
  config?: Record<string, any> // Configuration schema
  price?: number // In cents
  revenueShare?: number // Percentage (0-100)
  downloadCount: number
  rating: number
  reviewCount: number
  createdAt: string
  updatedAt: string
  publishedAt?: string
}

export interface PackReview {
  id: string
  packId: string
  userId: string
  rating: number // 1-5
  comment?: string
  createdAt: string
}

export interface PackInstallation {
  id: string
  packId: string
  userId: string
  installedAt: string
  version: string
  config?: Record<string, any>
}

export interface RevenueShare {
  id: string
  packId: string
  authorId: string
  amount: number // In cents
  period: string // e.g., "2024-01"
  status: 'pending' | 'paid' | 'failed'
  createdAt: string
  paidAt?: string
}

/**
 * Create pack (Pack Builder)
 */
export async function createPack(
  authorId: string,
  authorName: string,
  name: string,
  description: string,
  type: PackType,
  code?: string,
  config?: Record<string, any>
): Promise<Pack> {
  const supabase = await createClient()

  const pack: Pack = {
    id: `pack_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    name,
    description,
    type,
    authorId,
    authorName,
    version: '1.0.0',
    status: 'draft',
    verification: 'unverified',
    category: '',
    tags: [],
    code,
    config,
    downloadCount: 0,
    rating: 0,
    reviewCount: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }

  try {
    await supabase.from('marketplace_packs').insert({
      id: pack.id,
      name,
      description,
      type,
      author_id: authorId,
      author_name: authorName,
      version: pack.version,
      status: pack.status,
      verification: pack.verification,
      category: pack.category,
      tags: pack.tags,
      code,
      config: config ? JSON.stringify(config) : null,
      download_count: 0,
      rating: 0,
      review_count: 0,
      created_at: pack.createdAt,
      updated_at: pack.updatedAt,
    })

    return pack
  } catch (error) {
    console.warn('Failed to create pack:', error)
    throw error
  }
}

/**
 * Publish pack
 */
export async function publishPack(
  packId: string,
  authorId: string
): Promise<Pack> {
  const supabase = await createClient()

  // Verify ownership
  const { data: pack } = await supabase
    .from('marketplace_packs')
    .select('*')
    .eq('id', packId)
    .eq('author_id', authorId)
    .single()

  if (!pack) {
    throw new Error('Pack not found or unauthorized')
  }

  // Update status to pending review
  const updatedPack: Pack = {
    id: pack.id,
    name: pack.name,
    description: pack.description,
    type: pack.type,
    authorId: pack.author_id,
    authorName: pack.author_name,
    version: pack.version,
    status: 'pending_review',
    verification: pack.verification,
    category: pack.category,
    tags: pack.tags || [],
    code: pack.code,
    config: pack.config ? JSON.parse(pack.config) : undefined,
    price: pack.price,
    revenueShare: pack.revenue_share,
    downloadCount: pack.download_count || 0,
    rating: pack.rating || 0,
    reviewCount: pack.review_count || 0,
    createdAt: pack.created_at,
    updatedAt: new Date().toISOString(),
    publishedAt: pack.published_at,
  }

  try {
    await supabase
      .from('marketplace_packs')
      .update({
        status: 'pending_review',
        updated_at: updatedPack.updatedAt,
      })
      .eq('id', packId)

    return updatedPack
  } catch (error) {
    console.warn('Failed to publish pack:', error)
    throw error
  }
}

/**
 * Verify pack (admin action)
 */
export async function verifyPack(
  packId: string,
  verified: boolean
): Promise<Pack> {
  const supabase = await createClient()

  const { data: pack } = await supabase
    .from('marketplace_packs')
    .select('*')
    .eq('id', packId)
    .single()

  if (!pack) {
    throw new Error('Pack not found')
  }

  const verification: PackVerification = verified ? 'verified' : 'community'

  try {
    await supabase
      .from('marketplace_packs')
      .update({
        verification,
        status: verified ? 'approved' : pack.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', packId)

    return {
      id: pack.id,
      name: pack.name,
      description: pack.description,
      type: pack.type,
      authorId: pack.author_id,
      authorName: pack.author_name,
      version: pack.version,
      status: verified ? 'approved' : pack.status,
      verification,
      category: pack.category,
      tags: pack.tags || [],
      code: pack.code,
      config: pack.config ? JSON.parse(pack.config) : undefined,
      price: pack.price,
      revenueShare: pack.revenue_share,
      downloadCount: pack.download_count || 0,
      rating: pack.rating || 0,
      reviewCount: pack.review_count || 0,
      createdAt: pack.created_at,
      updatedAt: new Date().toISOString(),
      publishedAt: pack.published_at,
    }
  } catch (error) {
    console.warn('Failed to verify pack:', error)
    throw error
  }
}

/**
 * Search marketplace packs
 */
export async function searchPacks(
  query?: string,
  type?: PackType,
  category?: string,
  verification?: PackVerification,
  limit: number = 20,
  offset: number = 0
): Promise<Pack[]> {
  const supabase = await createClient()

  try {
    let queryBuilder = supabase
      .from('marketplace_packs')
      .select('*')
      .eq('status', 'published')
      .order('download_count', { ascending: false })
      .range(offset, offset + limit - 1)

    if (type) {
      queryBuilder = queryBuilder.eq('type', type)
    }

    if (category) {
      queryBuilder = queryBuilder.eq('category', category)
    }

    if (verification) {
      queryBuilder = queryBuilder.eq('verification', verification)
    }

    const { data } = await queryBuilder

    if (!data) {
      return []
    }

    // Filter by query if provided
    let packs = data.map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      type: p.type,
      authorId: p.author_id,
      authorName: p.author_name,
      version: p.version,
      status: p.status,
      verification: p.verification,
      category: p.category,
      tags: p.tags || [],
      code: p.code,
      config: p.config ? JSON.parse(p.config) : undefined,
      price: p.price,
      revenueShare: p.revenue_share,
      downloadCount: p.download_count || 0,
      rating: p.rating || 0,
      reviewCount: p.review_count || 0,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      publishedAt: p.published_at,
    }))

    if (query) {
      const lowerQuery = query.toLowerCase()
      packs = packs.filter(
        p =>
          p.name.toLowerCase().includes(lowerQuery) ||
          p.description.toLowerCase().includes(lowerQuery) ||
          p.tags.some((tag: string) => tag.toLowerCase().includes(lowerQuery))
      )
    }

    return packs
  } catch (error) {
    console.warn('Failed to search packs:', error)
    return []
  }
}

/**
 * Install pack
 */
export async function installPack(
  packId: string,
  userId: string,
  config?: Record<string, any>
): Promise<PackInstallation> {
  const supabase = await createClient()

  // Get pack
  const { data: pack } = await supabase
    .from('marketplace_packs')
    .select('*')
    .eq('id', packId)
    .eq('status', 'published')
    .single()

  if (!pack) {
    throw new Error('Pack not found or not published')
  }

  const installation: PackInstallation = {
    id: `install_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    packId,
    userId,
    installedAt: new Date().toISOString(),
    version: pack.version,
    config,
  }

  try {
    await supabase.from('pack_installations').insert({
      id: installation.id,
      pack_id: packId,
      user_id: userId,
      installed_at: installation.installedAt,
      version: installation.version,
      config: config ? JSON.stringify(config) : null,
    })

    // Increment download count
    await supabase
      .from('marketplace_packs')
      .update({ download_count: (pack.download_count || 0) + 1 })
      .eq('id', packId)

    // Record revenue share if paid pack
    if (pack.price && pack.price > 0 && pack.revenue_share) {
      await recordRevenueShare(packId, pack.author_id, pack.price, pack.revenue_share)
    }

    return installation
  } catch (error) {
    console.warn('Failed to install pack:', error)
    throw error
  }
}

/**
 * Record revenue share
 */
async function recordRevenueShare(
  packId: string,
  authorId: string,
  price: number,
  revenueSharePercent: number
): Promise<RevenueShare> {
  const supabase = await createClient()

  const amount = Math.round((price * revenueSharePercent) / 100)
  const period = new Date().toISOString().slice(0, 7) // YYYY-MM

  const revenueShare: RevenueShare = {
    id: `revenue_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    packId,
    authorId,
    amount,
    period,
    status: 'pending',
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('revenue_shares').insert({
      id: revenueShare.id,
      pack_id: packId,
      author_id: authorId,
      amount,
      period,
      status: revenueShare.status,
      created_at: revenueShare.createdAt,
    })

    return revenueShare
  } catch (error) {
    console.warn('Failed to record revenue share:', error)
    throw error
  }
}

/**
 * Review pack
 */
export async function reviewPack(
  packId: string,
  userId: string,
  rating: number,
  comment?: string
): Promise<PackReview> {
  const supabase = await createClient()

  if (rating < 1 || rating > 5) {
    throw new Error('Rating must be between 1 and 5')
  }

  const review: PackReview = {
    id: `review_${Date.now()}_${Math.random().toString(36).substring(7)}`,
    packId,
    userId,
    rating,
    comment,
    createdAt: new Date().toISOString(),
  }

  try {
    await supabase.from('pack_reviews').insert({
      id: review.id,
      pack_id: packId,
      user_id: userId,
      rating,
      comment,
      created_at: review.createdAt,
    })

    // Update pack rating
    const { data: reviews } = await supabase
      .from('pack_reviews')
      .select('rating')
      .eq('pack_id', packId)

    if (reviews && reviews.length > 0) {
      const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      await supabase
        .from('marketplace_packs')
        .update({
          rating: Math.round(avgRating * 10) / 10, // Round to 1 decimal
          review_count: reviews.length,
        })
        .eq('id', packId)
    }

    return review
  } catch (error) {
    console.warn('Failed to review pack:', error)
    throw error
  }
}

/**
 * Get pack by ID
 */
export async function getPack(packId: string): Promise<Pack | null> {
  const supabase = await createClient()

  try {
    const { data: pack } = await supabase
      .from('marketplace_packs')
      .select('*')
      .eq('id', packId)
      .single()

    if (!pack) {
      return null
    }

    return {
      id: pack.id,
      name: pack.name,
      description: pack.description,
      type: pack.type,
      authorId: pack.author_id,
      authorName: pack.author_name,
      version: pack.version,
      status: pack.status,
      verification: pack.verification,
      category: pack.category,
      tags: pack.tags || [],
      code: pack.code,
      config: pack.config ? JSON.parse(pack.config) : undefined,
      price: pack.price,
      revenueShare: pack.revenue_share,
      downloadCount: pack.download_count || 0,
      rating: pack.rating || 0,
      reviewCount: pack.review_count || 0,
      createdAt: pack.created_at,
      updatedAt: pack.updated_at,
      publishedAt: pack.published_at,
    }
  } catch (error) {
    console.warn('Failed to get pack:', error)
    return null
  }
}

/**
 * Get user's installed packs
 */
export async function getUserInstalledPacks(userId: string): Promise<Pack[]> {
  const supabase = await createClient()

  try {
    const { data: installations } = await supabase
      .from('pack_installations')
      .select('pack_id')
      .eq('user_id', userId)

    if (!installations || installations.length === 0) {
      return []
    }

    const packIds = installations.map(i => i.pack_id)
    const { data: packs } = await supabase
      .from('marketplace_packs')
      .select('*')
      .in('id', packIds)

    if (!packs) {
      return []
    }

    return packs.map(p => ({
      id: p.id,
      name: p.name,
      description: p.description,
      type: p.type,
      authorId: p.author_id,
      authorName: p.author_name,
      version: p.version,
      status: p.status,
      verification: p.verification,
      category: p.category,
      tags: p.tags || [],
      code: p.code,
      config: p.config ? JSON.parse(p.config) : undefined,
      price: p.price,
      revenueShare: p.revenue_share,
      downloadCount: p.download_count || 0,
      rating: p.rating || 0,
      reviewCount: p.review_count || 0,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
      publishedAt: p.published_at,
    }))
  } catch (error) {
    console.warn('Failed to get user installed packs:', error)
    return []
  }
}

/**
 * Get author's revenue shares
 */
export async function getAuthorRevenue(
  authorId: string,
  period?: string
): Promise<RevenueShare[]> {
  const supabase = await createClient()

  try {
    let query = supabase
      .from('revenue_shares')
      .select('*')
      .eq('author_id', authorId)
      .order('created_at', { ascending: false })

    if (period) {
      query = query.eq('period', period)
    }

    const { data } = await query

    if (!data) {
      return []
    }

    return data.map(r => ({
      id: r.id,
      packId: r.pack_id,
      authorId: r.author_id,
      amount: r.amount,
      period: r.period,
      status: r.status,
      createdAt: r.created_at,
      paidAt: r.paid_at,
    }))
  } catch (error) {
    console.warn('Failed to get author revenue:', error)
    return []
  }
}
