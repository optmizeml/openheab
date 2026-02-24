/**
 * UNIFIED EXPLANATION OBJECT
 * 
 * Standard structure for self-explaining system responses.
 * Answers: what happened, why it happened, what will happen next, who is responsible.
 */

import type { Responsibility } from './responsibility'

export interface Explanation {
  what: string // What happened (<= 140 chars)
  why: string // Why it happened (<= 140 chars)
  next: string // What will happen next (<= 140 chars)
  responsibility: Responsibility // Who is responsible
}

/**
 * Build explanation from components.
 */
export function buildExplanation(params: {
  what: string
  why: string
  next: string
  responsibility: Responsibility
}): Explanation {
  return {
    what: params.what.length > 140 ? params.what.substring(0, 137) + '...' : params.what,
    why: params.why.length > 140 ? params.why.substring(0, 137) + '...' : params.why,
    next: params.next.length > 140 ? params.next.substring(0, 137) + '...' : params.next,
    responsibility: params.responsibility,
  }
}
