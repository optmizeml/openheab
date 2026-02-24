/**
 * Protocol Version Constants
 * 
 * ExecutionOS protocol versioning for stable external contracts.
 * Never change automatically - only bump manually in future releases.
 */

export const PROTOCOL_VERSION = '1.0'
export const PROTOCOL_SEMANTICS = 'stable'
export const PROTOCOL_STABILITY = 'guaranteed'

/**
 * Protocol version header name.
 */
export const PROTOCOL_VERSION_HEADER = 'X-ExecutionOS-Protocol'

/**
 * Protocol semantics header name.
 */
export const PROTOCOL_SEMANTICS_HEADER = 'X-ExecutionOS-Semantics'

/**
 * Protocol stability header name.
 */
export const PROTOCOL_STABILITY_HEADER = 'X-ExecutionOS-Stability'
