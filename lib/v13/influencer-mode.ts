/**
 * V13 — Influencer Safe Mode (demos only)
 * V13_INFLUENCER_MODE=true: force strict_mode=false, exposure=100%, disable auto-throttle.
 * Never default to true. Does not modify execution or Guardian.
 */

export function isInfluencerMode(): boolean {
  const v = process.env.V13_INFLUENCER_MODE
  if (v === undefined || v === '') return false
  return v.toLowerCase() === 'true' || v === '1'
}
