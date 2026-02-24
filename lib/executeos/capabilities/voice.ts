/**
 * Voice/Phone Calling Capabilities
 * 
 * PHASE 1A: Complete phone calling implementation
 * Re-exports from voice/call.ts
 */

export { phoneCallComplete as phoneCall } from './voice/call'
export { summarizeCall } from './voice/summarize'
export { generateCallFallback } from './voice/fallback'
export type { CallSummary } from './voice/summarize'
export type { CallFallback } from './voice/fallback'
