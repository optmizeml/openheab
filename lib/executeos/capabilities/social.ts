/**
 * Social Media Capabilities
 * 
 * PHASE 1B: Enhanced social posting with platform-specific implementations,
 * fallback ladders, and proof generation
 * Supports: Twitter/X, LinkedIn, Instagram, Facebook
 */

// Re-export enhanced implementation
export { socialPostEnhanced as socialPost } from './social/enhanced'
export { socialDM } from './social/dm'

// Re-export platform-specific functions
export { postToLinkedIn } from './social/linkedin'
export { postToTwitter } from './social/twitter'
export { postToInstagram } from './social/instagram'
