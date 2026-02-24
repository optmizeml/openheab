#!/usr/bin/env tsx
/**
 * External Verifier Script
 * 
 * A third party can run this script to verify an ExecutionOS reference independently.
 * 
 * Usage:
 *   npx tsx scripts/external/verify-reference.ts <reference>
 * 
 * Example:
 *   npx tsx scripts/external/verify-reference.ts executionos://ref/abc123
 * 
 * No internal imports allowed - must work using only public HTTP calls.
 */

const BASE_URL = process.env.EXECUTIONOS_BASE_URL || 'https://app.executeos.com'

interface VerifyResponse {
  exists: boolean
  execution_event_id?: string
  canonical?: boolean
  settlement_finality?: string
  hash_proof?: string
  signed_payload_valid?: boolean
}

interface ReproduceResponse {
  inputs_hash: string
  derived_state_hash: string
  canonical: boolean
  finality: string
  verification_steps: string[]
}

/**
 * Parse executionos://ref URL
 */
export function parseReference(ref: string): string | null {
  const match = ref.match(/executionos:\/\/ref\/([a-zA-Z0-9_-]+)/)
  if (match) {
    return match[1]
  }
  // Also accept plain execution event ID
  if (/^[a-zA-Z0-9_-]+$/.test(ref)) {
    return ref
  }
  return null
}

/**
 * Fetch verify endpoint
 */
async function fetchVerify(executionEventId: string): Promise<VerifyResponse> {
  const url = `${BASE_URL}/api/verify/event/${executionEventId}`
  const response = await fetch(url)
  
  if (!response.ok) {
    throw new Error(`Verify endpoint returned ${response.status}`)
  }
  
  return response.json()
}

/**
 * Fetch reproduce endpoint
 */
async function fetchReproduce(executionEventId: string): Promise<ReproduceResponse> {
  const url = `${BASE_URL}/api/public/reproduce/${executionEventId}`
  const response = await fetch(url)
  
  if (!response.ok) {
    throw new Error(`Reproduce endpoint returned ${response.status}`)
  }
  
  return response.json()
}

/**
 * Verify protocol headers
 */
function verifyProtocolHeaders(response: Response): boolean {
  const protocolVersion = response.headers.get('X-ExecutionOS-Protocol')
  const protocolSemantics = response.headers.get('X-ExecutionOS-Semantics')
  const protocolStability = response.headers.get('X-ExecutionOS-Stability')
  
  if (protocolVersion !== '1.0') {
    console.error(`❌ Invalid protocol version: ${protocolVersion}`)
    return false
  }
  
  if (protocolSemantics !== 'stable') {
    console.error(`❌ Invalid protocol semantics: ${protocolSemantics}`)
    return false
  }
  
  if (protocolStability !== 'guaranteed') {
    console.warn(`⚠️  Protocol stability: ${protocolStability}`)
  }
  
  return true
}

/**
 * Main verification logic
 */
async function verifyReference(reference: string): Promise<boolean> {
  console.log(`Verifying reference: ${reference}`)
  
  // Parse reference
  const executionEventId = parseReference(reference)
  if (!executionEventId) {
    console.error('❌ Invalid reference format. Expected: executionos://ref/<id> or <id>')
    return false
  }
  
  console.log(`Execution Event ID: ${executionEventId}`)
  
  try {
    // Fetch verify endpoint
    console.log('\n1. Fetching verify endpoint...')
    const verifyResponse = await fetch(`${BASE_URL}/api/verify/event/${executionEventId}`)
    const verifyHeaders = verifyProtocolHeaders(verifyResponse)
    if (!verifyHeaders) {
      return false
    }
    
    const verifyData = await verifyResponse.json() as VerifyResponse
    
    if (!verifyData.exists) {
      console.error('❌ Execution event not found')
      return false
    }
    
    console.log(`   ✓ Event exists`)
    console.log(`   ✓ Canonical: ${verifyData.canonical}`)
    console.log(`   ✓ Finality: ${verifyData.settlement_finality}`)
    
    // Fetch reproduce endpoint
    console.log('\n2. Fetching reproduce endpoint...')
    const reproduceResponse = await fetch(`${BASE_URL}/api/public/reproduce/${executionEventId}`)
    const reproduceHeaders = verifyProtocolHeaders(reproduceResponse)
    if (!reproduceHeaders) {
      return false
    }
    
    const reproduceData = await reproduceResponse.json() as ReproduceResponse
    
    console.log(`   ✓ Inputs hash: ${reproduceData.inputs_hash.slice(0, 16)}...`)
    console.log(`   ✓ Derived state hash: ${reproduceData.derived_state_hash.slice(0, 16)}...`)
    console.log(`   ✓ Canonical: ${reproduceData.canonical}`)
    console.log(`   ✓ Finality: ${reproduceData.finality}`)
    console.log(`   ✓ Verification steps: ${reproduceData.verification_steps.join(', ')}`)
    
    // Verify consistency
    if (verifyData.canonical !== reproduceData.canonical) {
      console.error('❌ Canonical status mismatch between verify and reproduce')
      return false
    }
    
    if (verifyData.settlement_finality !== reproduceData.finality) {
      console.error('❌ Finality mismatch between verify and reproduce')
      return false
    }
    
    console.log('\n✅ PASS - Reference verified successfully')
    return true
  } catch (error) {
    console.error(`\n❌ FAIL - Verification error: ${error instanceof Error ? error.message : String(error)}`)
    return false
  }
}

// Main
if (require.main === module) {
  const reference = process.argv[2]
  if (!reference) {
    console.error('Usage: tsx verify-reference.ts <reference>')
    console.error('Example: tsx verify-reference.ts executionos://ref/abc123')
    process.exit(1)
  }
  
  verifyReference(reference)
    .then((success) => {
      process.exit(success ? 0 : 1)
    })
    .catch((error) => {
      console.error('Fatal error:', error)
      process.exit(1)
    })
}

export { verifyReference }
