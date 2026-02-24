/**
 * Receipt copy and levels — client-safe (no server/Supabase).
 * Use from 'use client' components. Server receipt logic stays in receipts.ts.
 */

export type ReceiptLevel = 'none' | 'verified' | 'must_rely' | 'insured'

export interface ReceiptCopy {
  level: ReceiptLevel
  badge: string
  message: string
}

export const RECEIPT_COPY: Record<ReceiptLevel, ReceiptCopy> = {
  none: {
    level: 'none',
    badge: '',
    message: '',
  },
  verified: {
    level: 'verified',
    badge: 'VERIFIED',
    message: 'Verified outcome',
  },
  must_rely: {
    level: 'must_rely',
    badge: 'MUST-RELY',
    message: 'Never check again (Reliance Mandate)',
  },
  insured: {
    level: 'insured',
    badge: 'INSURED',
    message: 'Never check again (Insured)',
  },
}

export function getReceiptCopy(level: ReceiptLevel): ReceiptCopy {
  return RECEIPT_COPY[level]
}
