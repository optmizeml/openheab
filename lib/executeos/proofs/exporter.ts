/**
 * Proof Bundle Exporter
 * 
 * Exports proof bundles as:
 * - PDF (formatted receipt)
 * - Markdown (readable format)
 * - JSON (machine-readable)
 * 
 * Includes:
 * - What was done
 * - Proof (links/IDs/screenshots)
 * - Next steps
 * - Time saved estimate
 * - Share button (public proof page)
 */

import { ProofBundle } from './bundles'
import { getRunProofs, getIdentityProofs } from './bundles'
import { createClient } from '@/lib/supabase/server'

export interface ExportedProofBundle {
  format: 'pdf' | 'markdown' | 'json'
  content: string | Buffer
  filename: string
  mimeType: string
}

export interface ProofBundleExportOptions {
  includeScreenshots?: boolean
  includeDomSnapshots?: boolean
  includeMetadata?: boolean
  watermark?: boolean
  referralLink?: string
}

/**
 * Export proof bundle as Markdown
 */
export async function exportProofBundleAsMarkdown(
  runId: string,
  options: ProofBundleExportOptions = {}
): Promise<ExportedProofBundle> {
  const proofs = await getRunProofs(runId)
  const supabase = await createClient()

  // Get run details
  const { data: run } = await supabase
    .from('runs')
    .select('*')
    .eq('id', runId)
    .single()

  const { data: goal } = run?.goal_id
    ? await supabase
        .from('goals')
        .select('*')
        .eq('id', run.goal_id)
        .single()
    : { data: null }

  let markdown = `# Execution Proof Bundle\n\n`
  markdown += `**Run ID:** ${runId}\n`
  markdown += `**Created:** ${new Date().toISOString()}\n`
  if (goal) {
    markdown += `**Task:** ${goal.title || goal.type || 'Unknown'}\n`
  }
  markdown += `\n---\n\n`

  // What was done
  markdown += `## ✅ What Was Done\n\n`
  for (const proof of proofs) {
    markdown += `### ${proof.action} (${proof.provider})\n\n`
    markdown += `- **Action:** ${proof.action}\n`
    markdown += `- **Provider:** ${proof.provider}\n`
    markdown += `- **Timestamp:** ${proof.proof.timestamp}\n`
    
    if (proof.proof.id) {
      markdown += `- **ID:** ${proof.proof.id}\n`
    }
    if (proof.proof.link) {
      markdown += `- **Link:** ${proof.proof.link}\n`
    }
    if (proof.proof.receipt) {
      markdown += `- **Receipt:** ${JSON.stringify(proof.proof.receipt, null, 2)}\n`
    }
    markdown += `\n`
  }

  // Proof section
  markdown += `## 🧾 Proof\n\n`
  for (const proof of proofs) {
    markdown += `### ${proof.action}\n\n`
    
    if (proof.proof.id) {
      markdown += `**External ID:** ${proof.proof.id}\n\n`
    }
    if (proof.proof.link) {
      markdown += `**Link:** [${proof.proof.link}](${proof.proof.link})\n\n`
    }
    if (options.includeScreenshots && proof.proof.screenshot) {
      markdown += `**Screenshot:** [View screenshot](${proof.proof.screenshot})\n\n`
    }
    if (options.includeDomSnapshots && proof.proof.metadata?.domSnapshot) {
      markdown += `**DOM Snapshot:** Available in JSON export\n\n`
    }
  }

  // Next steps
  markdown += `## 🔜 Next Steps\n\n`
  if (goal) {
    // Get next actions from goal
    const { data: nextActions } = await supabase
      .from('execution_events')
      .select('*')
      .eq('goal_id', goal.id)
      .eq('kind', 'next_action')
      .order('ts', { ascending: false })
      .limit(3)

    if (nextActions && nextActions.length > 0) {
      for (const action of nextActions) {
        markdown += `- ${action.message || action.data?.action || 'Next action'}\n`
      }
    } else {
      markdown += `- Review results\n`
      markdown += `- Follow up as needed\n`
    }
  }

  // Time saved
  markdown += `\n## ⏱ Time Saved\n\n`
  const estimatedTime = proofs.length * 5 // 5 minutes per action
  markdown += `**Estimated time saved:** ${estimatedTime} minutes\n\n`

  // Share link
  if (options.referralLink) {
    markdown += `\n## 📤 Share\n\n`
    markdown += `Share this proof: [${options.referralLink}](${options.referralLink})\n\n`
  }

  // Watermark
  if (options.watermark) {
    markdown += `\n---\n\n`
    markdown += `*Powered by ExecuteOS - Your Personal Operating System*\n`
  }

  return {
    format: 'markdown',
    content: markdown,
    filename: `proof-bundle-${runId}.md`,
    mimeType: 'text/markdown',
  }
}

/**
 * Export proof bundle as JSON
 */
export async function exportProofBundleAsJSON(
  runId: string,
  options: ProofBundleExportOptions = {}
): Promise<ExportedProofBundle> {
  const proofs = await getRunProofs(runId)
  const supabase = await createClient()

  // Get run details
  const { data: run } = await supabase
    .from('runs')
    .select('*')
    .eq('id', runId)
    .single()

  const { data: goal } = run?.goal_id
    ? await supabase
        .from('goals')
        .select('*')
        .eq('id', run.goal_id)
        .single()
    : { data: null }

  const bundle = {
    runId,
    createdAt: new Date().toISOString(),
    task: goal ? {
      id: goal.id,
      title: goal.title,
      type: goal.type,
    } : null,
    proofs: proofs.map(p => ({
      id: p.id,
      provider: p.provider,
      action: p.action,
      proof: {
        ...p.proof,
        // Include screenshots/DOM if requested
        screenshot: options.includeScreenshots ? p.proof.screenshot : undefined,
        domSnapshot: options.includeDomSnapshots ? p.proof.metadata?.domSnapshot : undefined,
      },
      createdAt: p.createdAt,
    })),
    metadata: options.includeMetadata ? {
      run,
      goal,
    } : undefined,
    watermark: options.watermark ? 'Powered by ExecuteOS' : undefined,
    referralLink: options.referralLink,
  }

  return {
    format: 'json',
    content: JSON.stringify(bundle, null, 2),
    filename: `proof-bundle-${runId}.json`,
    mimeType: 'application/json',
  }
}

/**
 * Export proof bundle as PDF (simplified - would use PDF library in production)
 */
export async function exportProofBundleAsPDF(
  runId: string,
  options: ProofBundleExportOptions = {}
): Promise<ExportedProofBundle> {
  // In production, would use a PDF library like pdfkit or puppeteer
  // For now, return markdown as placeholder
  const markdown = await exportProofBundleAsMarkdown(runId, options)
  
  // Convert markdown to HTML then PDF (simplified)
  // In production: use markdown-to-html then html-to-pdf
  
  return {
    format: 'pdf',
    content: Buffer.from(markdown.content as string), // Placeholder
    filename: `proof-bundle-${runId}.pdf`,
    mimeType: 'application/pdf',
  }
}

/**
 * Generate public share page URL
 */
export async function generatePublicShareUrl(
  runId: string,
  identityId: string
): Promise<{ url: string; slug: string }> {
  const supabase = await createClient()

  // Generate unique slug
  const slug = `proof-${runId.substring(0, 8)}-${Math.random().toString(36).substring(7)}`

  // Create public proof page
  const { data: page, error } = await supabase
    .from('public_proof_pages')
    .insert({
      run_id: runId,
      identity_id: identityId,
      public_slug: slug,
      title: `Execution Proof - ${new Date().toLocaleDateString()}`,
      view_count: 0,
      share_count: 0,
    })
    .select()
    .single()

  if (error) {
    throw new Error(`Failed to create public proof page: ${error.message}`)
  }

  return {
    url: `/r/proof/${slug}/share`,
    slug,
  }
}
