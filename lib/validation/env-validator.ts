/**
 * Environment Variable Validator
 * 
 * Validates all required environment variables at boot time
 */

export interface EnvValidationResult {
  valid: boolean
  missing: string[]
  warnings: string[]
  errors: string[]
}

export interface RequiredEnvVar {
  name: string
  required: boolean
  description: string
  category: 'core' | 'integrations' | 'optional'
}

const REQUIRED_ENV_VARS: RequiredEnvVar[] = [
  // Core
  { name: 'NEXT_PUBLIC_SUPABASE_URL', required: true, description: 'Supabase project URL', category: 'core' },
  { name: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', required: true, description: 'Supabase anon key', category: 'core' },
  { name: 'SUPABASE_SERVICE_ROLE_KEY', required: true, description: 'Supabase service role key', category: 'core' },
  { name: 'OPENAI_API_KEY', required: true, description: 'OpenAI API key', category: 'core' },
  
  // OAuth
  { name: 'GOOGLE_CLIENT_ID', required: false, description: 'Google OAuth client ID', category: 'integrations' },
  { name: 'GOOGLE_CLIENT_SECRET', required: false, description: 'Google OAuth client secret', category: 'integrations' },
  { name: 'SLACK_CLIENT_ID', required: false, description: 'Slack OAuth client ID', category: 'integrations' },
  { name: 'SLACK_CLIENT_SECRET', required: false, description: 'Slack OAuth client secret', category: 'integrations' },
  { name: 'NOTION_CLIENT_ID', required: false, description: 'Notion OAuth client ID', category: 'integrations' },
  { name: 'NOTION_CLIENT_SECRET', required: false, description: 'Notion OAuth client secret', category: 'integrations' },
  
  // Search
  { name: 'SERPAPI_API_KEY', required: false, description: 'SerpAPI key for web search', category: 'optional' },
  { name: 'SEARCH_API_KEY', required: false, description: 'Generic search API key', category: 'optional' },
  
  // Optional
  { name: 'BETA_STRICT', required: false, description: 'Beta strict mode flag', category: 'optional' },
]

export function validateEnvironment(): EnvValidationResult {
  const missing: string[] = []
  const warnings: string[] = []
  const errors: string[] = []

  for (const envVar of REQUIRED_ENV_VARS) {
    const value = process.env[envVar.name]
    
    if (envVar.required && !value) {
      missing.push(envVar.name)
      errors.push(`Missing required env var: ${envVar.name} (${envVar.description})`)
    } else if (!envVar.required && !value && envVar.category === 'integrations') {
      warnings.push(`Optional integration env var not set: ${envVar.name} (${envVar.description})`)
    }
  }

  // Check for search API (at least one should be set)
  if (!process.env.SERPAPI_API_KEY && !process.env.SEARCH_API_KEY) {
    warnings.push('No search API key configured (SERPAPI_API_KEY or SEARCH_API_KEY). Web search will not work.')
  }

  // Check for OAuth completeness
  const googleIncomplete = (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)
  const slackIncomplete = (!process.env.SLACK_CLIENT_ID || !process.env.SLACK_CLIENT_SECRET)
  const notionIncomplete = (!process.env.NOTION_CLIENT_ID || !process.env.NOTION_CLIENT_SECRET)

  if (googleIncomplete) {
    warnings.push('Google OAuth not fully configured (need both CLIENT_ID and CLIENT_SECRET)')
  }
  if (slackIncomplete) {
    warnings.push('Slack OAuth not fully configured (need both CLIENT_ID and CLIENT_SECRET)')
  }
  if (notionIncomplete) {
    warnings.push('Notion OAuth not fully configured (need both CLIENT_ID and CLIENT_SECRET)')
  }

  return {
    valid: errors.length === 0,
    missing,
    warnings,
    errors,
  }
}

export function getEnvStatusSummary(): {
  core: 'ok' | 'missing'
  integrations: string[]
  optional: string[]
} {
  const result = validateEnvironment()
  
  const core = result.errors.length > 0 ? 'missing' : 'ok'
  const integrations: string[] = []
  const optional: string[] = []

  for (const envVar of REQUIRED_ENV_VARS) {
    const value = process.env[envVar.name]
    if (!value) {
      if (envVar.category === 'integrations') {
        integrations.push(envVar.name)
      } else if (envVar.category === 'optional') {
        optional.push(envVar.name)
      }
    }
  }

  return { core, integrations, optional }
}
