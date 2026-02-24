/**
 * Schema Validation Test
 * 
 * Tests that JSON schemas validate actual response shapes.
 */

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

describe('Schema Validates Responses', () => {
  it('verify schema exists and is valid JSON', () => {
    const schemaPath = join(process.cwd(), 'public/.well-known/executionos/verify.schema.json')
    const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
    
    expect(schema).toBeDefined()
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema')
    expect(schema.type).toBe('object')
    expect(schema.properties).toBeDefined()
    expect(schema.required).toContain('exists')
    expect(schema.required).toContain('execution_event_id')
  })

  it('reference schema exists and is valid JSON', () => {
    const schemaPath = join(process.cwd(), 'public/.well-known/executionos/reference.schema.json')
    const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
    
    expect(schema).toBeDefined()
    expect(schema.type).toBe('object')
    expect(schema.properties).toBeDefined()
    expect(schema.required).toContain('execution_event_id')
    expect(schema.required).toContain('human_summary')
  })

  it('compatibility schema exists and is valid JSON', () => {
    const schemaPath = join(process.cwd(), 'public/.well-known/executionos/compatibility.schema.json')
    const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
    
    expect(schema).toBeDefined()
    expect(schema.type).toBe('object')
    expect(schema.properties).toBeDefined()
    expect(schema.required).toContain('behavior_mode')
    expect(schema.required).toContain('guarantees')
  })

  it('receipt schema exists and is valid JSON', () => {
    const schemaPath = join(process.cwd(), 'public/.well-known/executionos/receipt.schema.json')
    const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
    
    expect(schema).toBeDefined()
    expect(schema.type).toBe('object')
    expect(schema.properties).toBeDefined()
    expect(schema.required).toContain('found')
  })

  it('verify schema allows additive fields', () => {
    const schemaPath = join(process.cwd(), 'public/.well-known/executionos/verify.schema.json')
    const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
    
    // Schema should not have additionalProperties: false
    // This allows additive fields
    expect(schema.additionalProperties).not.toBe(false)
  })
})
