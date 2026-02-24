/**
 * OpenHeab — Brand tokens (single source of truth)
 * Premium, minimal. Used by components and globals.css mapping.
 */

export const colors = {
  midnight: '#0B0F14',
  graphite: '#1A222C',
  mutedBlue: '#4A90E2',
  success: '#00C26F',
  offWhite: '#F5F7FA',
  muted: '#9CA3AF',
  /** Status: all clear */
  stable: '#00C26F',
  /** Status: needs user input */
  attention: '#E5B021',
  /** Status: blocked / error */
  blocked: '#DC3545',
  /** Status: queued / in progress */
  queued: '#4A90E2',
} as const

export const radii = {
  default: 12,
  button: 12,
  card: 12,
} as const

export const typography = {
  h1: { size: '2rem', weight: 700, lineHeight: 1.2 },
  h2: { size: '1.5rem', weight: 600, lineHeight: 1.3 },
  body: { size: '1rem', weight: 400, lineHeight: 1.5 },
  small: { size: '0.875rem', weight: 400, lineHeight: 1.4 },
} as const

export const spacing = {
  4: 4,
  8: 8,
  12: 12,
  16: 16,
  24: 24,
  32: 32,
} as const

/** For use in Tailwind arbitrary values or inline styles */
export const tokens = {
  colors,
  radii,
  typography,
  spacing,
} as const
