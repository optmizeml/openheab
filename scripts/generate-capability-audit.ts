#!/usr/bin/env tsx
/**
 * Capability Coverage Report Generator
 * 
 * Automatically audits the codebase and generates a capability coverage report
 * comparing what exists vs what's missing from a canonical capability taxonomy.
 */

import { readFileSync, readdirSync, statSync } from 'fs'
import { join } from 'path'
import { glob } from 'glob'

interface Capability {
  id: string
  name: string
  category: string
  status: 'complete' | 'partial' | 'missing' | 'unknown'
  evidence?: string[]
  notes?: string
}

interface Category {
  name: string
  capabilities: Capability[]
  completionRate: number
}

interface AuditReport {
  generatedAt: string
  totalCapabilities: number
  complete: number
  partial: number
  missing: number
  categories: Category[]
  summary: {
    byCategory: Record<string, { complete: number; partial: number; missing: number }>
    priorityGaps: string[]
  }
}

// Canonical capability taxonomy
const CAPABILITY_TAXONOMY: Record<string, string[]> = {
  'Model/AI': [
    'multi-model-orchestration',
    'context-window-extreme-scale',
    'formal-reasoning-verification',
    'multi-turn-coherence',
    'persona-conflict-resolution',
    'tool-use-guardrails',
    'content-watermarking',
  ],
  'Memory/Personalization': [
    'long-term-memory-forget',
    'preference-learning-decision-patterns',
    'preference-learning-schedule-habits',
    'preference-learning-formats',
    'dont-suggest-x',
    'personal-knowledge-graph',
    'multi-user-household',
    'cross-device-continuity',
  ],
  'Browsing/Web': [
    'browser-cognition-infinite-scroll',
    'browser-cognition-lazy-loading',
    'browser-cognition-spa',
    'browser-cognition-modals',
    'browser-cognition-region-language',
    'anti-bot-rotating-approaches',
    'anti-bot-session-recovery',
    'web-extraction-dsl',
    'recorded-macros',
    'per-site-learned-selectors',
    'headless-headed-switching',
  ],
  'File/Multimodal': [
    'office-docx-pptx',
    'spreadsheet-formula',
    'image-editing-generation',
    'video-editing-clips',
    'video-editing-subtitles',
    'meeting-transcription-live',
    'handwritten-ocr',
    'diagram-understanding',
  ],
  'Execution/Automation': [
    'background-execution-scheduling',
    'background-execution-notifications',
    'offline-retry-persistence',
    'multi-step-transactional-safety',
    'connector-microsoft365',
    'connector-salesforce-native',
    'connector-pipedrive-native',
    'connector-zendesk',
    'connector-shopify',
    'connector-stripe',
    'connector-quickbooks',
    'connector-github-native',
    'connector-airtable',
    'connector-monday',
    'connector-clickup',
    'connector-zapier',
    'connector-whatsapp',
    'connector-imessage',
    'token-rotation',
    'multi-account-per-connector',
    'connector-health-auto-repair',
    'approval-batch-diff',
    'approval-per-field',
    'approval-simulate-toggle',
  ],
  'Real-Time Communications': [
    'inbound-email-auto-triage',
    'inbound-email-urgency',
    'inbound-email-draft-reply',
    'phone-calling-ai',
    'phone-calling-recording',
    'instagram-dm',
    'tiktok-dm',
    'linkedin-messaging',
    'twitter-posting',
    'unified-inbox',
  ],
  'Trust/Safety/Compliance': [
    'soc2-policies',
    'iso27001-policies',
    'key-rotation-automation',
    'incident-response',
    'pii-detection',
    'pii-redaction',
    'data-retention-controls',
    'explainability-on-demand',
    'tamper-proof-audit-hash-chain',
    'content-safety-outputs',
  ],
  'Product/UX': [
    'onboarding-magical',
    'mobile-app',
    'push-notifications',
    'account-recovery',
    'billing-coupons',
    'billing-trials',
    'billing-prorated',
    'localization-ui',
    'localization-outputs',
    'accessibility-keyboard',
    'accessibility-screen-readers',
  ],
  'Marketplace': [
    'pack-discovery-ux',
    'pack-permissions-ui',
    'pack-sandbox',
    'creator-payouts',
    'pack-analytics',
    'moderation-tooling',
  ],
  'Growth/Distribution': [
    'share-image-generation',
    'referral-fraud-prevention',
    'virality-loops-teams',
    'seo-programmatic-pages',
    'lifecycle-marketing',
  ],
  'Replace-Me Scenarios': [
    'school-assignment-planning',
    'school-citations',
    'home-meal-planning',
    'home-grocery-ordering',
    'home-bills-scheduling',
    'career-interview-prep',
    'career-job-tracking',
    'money-budgeting',
    'money-statement-parsing',
    'health-appointment-coordination',
    'legal-form-filling',
  ],
}

// Evidence patterns to search for
const EVIDENCE_PATTERNS: Record<string, RegExp[]> = {
  'multi-model-orchestration': [
    /anthropic|claude|google.*gemini|local.*model/i,
    /model.*router|multi.*model|vendor.*fallback/i,
  ],
  'context-window-extreme-scale': [
    /multi.*million.*token|extreme.*scale|rag|retrieval/i,
  ],
  'formal-reasoning-verification': [
    /smt|lean|verification|proof.*check/i,
  ],
  'browser-cognition-infinite-scroll': [
    /infinite.*scroll|scroll.*load|lazy.*load/i,
  ],
  'connector-microsoft365': [
    /microsoft.*365|outlook.*connector|onedrive|teams.*connector/i,
  ],
  'connector-salesforce-native': [
    /salesforce.*native|salesforce.*connector/i,
  ],
  'phone-calling-ai': [
    /phone.*call|voice.*call|twilio.*voice/i,
  ],
  'mobile-app': [
    /mobile.*app|react.*native|expo|ios.*app|android.*app/i,
  ],
  'pii-detection': [
    /pii.*detect|personally.*identifiable|redact.*pii/i,
  ],
}

/**
 * Search codebase for evidence of capability
 */
function searchForCapability(capabilityId: string, codebasePath: string = '.'): {
  found: boolean
  evidence: string[]
} {
  const patterns = EVIDENCE_PATTERNS[capabilityId] || []
  const evidence: string[] = []

  if (patterns.length === 0) {
    return { found: false, evidence: [] }
  }

  try {
    // Search in TypeScript/JavaScript files
    const files = glob.sync('**/*.{ts,tsx,js,jsx}', {
      cwd: codebasePath,
      ignore: ['**/node_modules/**', '**/.next/**', '**/dist/**'],
    })

    for (const file of files) {
      try {
        const content = readFileSync(join(codebasePath, file), 'utf-8')
        for (const pattern of patterns) {
          if (pattern.test(content)) {
            evidence.push(`${file}:${pattern.source}`)
            break
          }
        }
      } catch (error) {
        // Skip files that can't be read
      }
    }
  } catch (error) {
    // If glob fails, return empty
  }

  return {
    found: evidence.length > 0,
    evidence: evidence.slice(0, 5), // Limit to 5 evidence items
  }
}

/**
 * Check if capability file exists
 */
function checkFileExists(capabilityId: string, codebasePath: string = '.'): boolean {
  // Map capability IDs to likely file paths
  const fileMappings: Record<string, string[]> = {
    'multi-model-orchestration': ['lib/executeos/model-router.ts'],
    'long-term-memory-forget': ['lib/executeos/personal-os.ts', 'lib/executeos/memory-policy.ts'],
    'browser-cognition-infinite-scroll': ['lib/connectors/browser-connector.ts', 'lib/connectors/browser-reliability.ts'],
    'connector-microsoft365': ['lib/connectors/**/*microsoft*.ts', 'lib/connectors/**/*365*.ts'],
    'phone-calling-ai': ['lib/executeos/**/*phone*.ts', 'lib/executeos/**/*call*.ts'],
    'mobile-app': ['app/**/*mobile*.ts', 'mobile/**'],
    'pii-detection': ['lib/executeos/security/**'],
  }

  const paths = fileMappings[capabilityId] || []
  for (const path of paths) {
    try {
      const files = glob.sync(path, { cwd: codebasePath })
      if (files.length > 0) {
        return true
      }
    } catch (error) {
      // Continue
    }
  }

  return false
}

/**
 * Determine capability status
 */
function determineStatus(capabilityId: string, codebasePath: string = '.'): {
  status: 'complete' | 'partial' | 'missing' | 'unknown'
  evidence: string[]
  notes?: string
} {
  // Check file existence
  const fileExists = checkFileExists(capabilityId, codebasePath)

  // Search for evidence
  const searchResult = searchForCapability(capabilityId, codebasePath)

  // Determine status
  if (fileExists && searchResult.found) {
    return {
      status: 'complete',
      evidence: searchResult.evidence,
    }
  } else if (fileExists || searchResult.found) {
    return {
      status: 'partial',
      evidence: searchResult.evidence,
      notes: fileExists ? 'File exists but no code evidence' : 'Code evidence found but no dedicated file',
    }
  } else {
    return {
      status: 'missing',
      evidence: [],
    }
  }
}

/**
 * Generate audit report
 */
export function generateAuditReport(codebasePath: string = '.'): AuditReport {
  const categories: Category[] = []
  let totalCapabilities = 0
  let complete = 0
  let partial = 0
  let missing = 0

  const summaryByCategory: Record<string, { complete: number; partial: number; missing: number }> = {}

  for (const [categoryName, capabilityIds] of Object.entries(CAPABILITY_TAXONOMY)) {
    const capabilities: Capability[] = []
    let categoryComplete = 0
    let categoryPartial = 0
    let categoryMissing = 0

    for (const capabilityId of capabilityIds) {
      totalCapabilities++
      const { status, evidence, notes } = determineStatus(capabilityId, codebasePath)

      capabilities.push({
        id: capabilityId,
        name: capabilityId.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
        category: categoryName,
        status,
        evidence,
        notes,
      })

      if (status === 'complete') {
        complete++
        categoryComplete++
      } else if (status === 'partial') {
        partial++
        categoryPartial++
      } else {
        missing++
        categoryMissing++
      }
    }

    const completionRate = (categoryComplete + categoryPartial * 0.5) / capabilityIds.length

    categories.push({
      name: categoryName,
      capabilities,
      completionRate,
    })

    summaryByCategory[categoryName] = {
      complete: categoryComplete,
      partial: categoryPartial,
      missing: categoryMissing,
    }
  }

  // Identify priority gaps (missing capabilities in high-impact categories)
  const priorityGaps: string[] = []
  const highImpactCategories = ['Execution/Automation', 'Real-Time Communications', 'Product/UX']
  for (const category of categories) {
    if (highImpactCategories.includes(category.name)) {
      for (const cap of category.capabilities) {
        if (cap.status === 'missing') {
          priorityGaps.push(`${category.name}: ${cap.name}`)
        }
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    totalCapabilities,
    complete,
    partial,
    missing,
    categories,
    summary: {
      byCategory: summaryByCategory,
      priorityGaps: priorityGaps.slice(0, 20), // Top 20 priority gaps
    },
  }
}

/**
 * Format report as markdown
 */
export function formatReportAsMarkdown(report: AuditReport): string {
  let markdown = `# Capability Coverage Report\n\n`
  markdown += `Generated: ${new Date(report.generatedAt).toLocaleString()}\n\n`
  markdown += `## Summary\n\n`
  markdown += `- **Total Capabilities**: ${report.totalCapabilities}\n`
  markdown += `- **Complete**: ${report.complete} (${((report.complete / report.totalCapabilities) * 100).toFixed(1)}%)\n`
  markdown += `- **Partial**: ${report.partial} (${((report.partial / report.totalCapabilities) * 100).toFixed(1)}%)\n`
  markdown += `- **Missing**: ${report.missing} (${((report.missing / report.totalCapabilities) * 100).toFixed(1)}%)\n\n`

  markdown += `## Priority Gaps\n\n`
  for (const gap of report.summary.priorityGaps) {
    markdown += `- ${gap}\n`
  }
  markdown += `\n`

  markdown += `## By Category\n\n`
  for (const category of report.categories) {
    markdown += `### ${category.name} (${(category.completionRate * 100).toFixed(1)}% complete)\n\n`
    markdown += `| Capability | Status | Evidence |\n`
    markdown += `|------------|--------|----------|\n`
    for (const cap of category.capabilities) {
      const statusEmoji = cap.status === 'complete' ? '✅' : cap.status === 'partial' ? '🟡' : '❌'
      const evidence = cap.evidence.length > 0 ? cap.evidence.join(', ') : '-'
      markdown += `| ${cap.name} | ${statusEmoji} ${cap.status} | ${evidence} |\n`
    }
    markdown += `\n`
  }

  return markdown
}

// CLI execution
if (require.main === module) {
  const codebasePath = process.argv[2] || '.'
  const report = generateAuditReport(codebasePath)
  const markdown = formatReportAsMarkdown(report)
  
  console.log(markdown)
  
  // Optionally write to file
  if (process.argv[3]) {
    require('fs').writeFileSync(process.argv[3], markdown)
    console.log(`\nReport written to ${process.argv[3]}`)
  }
}
