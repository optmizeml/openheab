#!/usr/bin/env node

/**
 * INTEGRATION COLLAPSE CLI
 * 
 * Commands:
 * - scan ./repo -> detect deletable code
 * - generate-adapter --system jira|xero|okta|custom
 * - create-patch -> generate git patch
 * - proof -> generate Proof-of-Deletion JSON
 */

import { Command } from 'commander'
import { scanRepository } from './scan'
import { generateAdapter } from './generate-adapter'
import { createPatch } from './create-patch'
import { generateProof } from './proof'

const program = new Command()

program
  .name('collapse-cli')
  .description('ExecutionOS Integration Collapse CLI')
  .version('1.0.0')

program
  .command('scan')
  .description('Scan repository for deletable code')
  .argument('<path>', 'Repository path')
  .option('-o, --output <file>', 'Output file (JSON)')
  .action(async (path: string, options: { output?: string }) => {
    const result = await scanRepository(path)
    
    if (options.output) {
      const fs = await import('fs/promises')
      await fs.writeFile(options.output, JSON.stringify(result, null, 2))
      console.log(`Results written to ${options.output}`)
    } else {
      console.log(JSON.stringify(result, null, 2))
    }
  })

program
  .command('generate-adapter')
  .description('Generate adapter skeleton for system')
  .requiredOption('-s, --system <system>', 'System type (jira|xero|okta|custom)')
  .option('-o, --output <dir>', 'Output directory', './adapter')
  .action(async (options) => {
    await generateAdapter(options.system, options.output)
    console.log(`Adapter generated in ${options.output}`)
  })

program
  .command('create-patch')
  .description('Create git patch for integration collapse')
  .option('-r, --repo <path>', 'Repository path', '.')
  .option('-o, --output <file>', 'Output patch file', './integration-collapse.patch')
  .option('--dry-run', 'Dry run (no patch created)')
  .action(async (options) => {
    await createPatch(options.repo, options.output, options.dryRun)
    if (!options.dryRun) {
      console.log(`Patch created: ${options.output}`)
    }
  })

program
  .command('proof')
  .description('Generate Proof-of-Deletion report')
  .requiredOption('-o, --org <id>', 'Organization ID')
  .requiredOption('-s, --system <name>', 'External system name')
  .option('-r, --repo <path>', 'Repository path for analysis', '.')
  .option('-o, --output <file>', 'Output file (JSON)', './proof-of-deletion.json')
  .action(async (options) => {
    const proof = await generateProof({
      organizationId: options.org,
      externalSystem: options.system,
      repoPath: options.repo,
    })
    
    const fs = await import('fs/promises')
    await fs.writeFile(options.output, JSON.stringify(proof, null, 2))
    console.log(`Proof-of-Deletion written to ${options.output}`)
  })

program
  .command('simulate')
  .description('Simulate value BEFORE integration (Instant Payoff Mode)')
  .option('--source <logfile>', 'Source log file to analyze')
  .option('--live <base_url>', 'Live endpoint URL to analyze')
  .option('-o, --output <file>', 'Output file (JSON)', './simulation-result.json')
  .action(async (options) => {
    if (!options.source && !options.live) {
      console.error('Error: Either --source or --live must be provided')
      process.exit(1)
    }

    const { simulate } = await import('./simulate')
    const result = await simulate({
      source: options.source,
      live: options.live,
      output: options.output,
    })

    if (options.output) {
      const fs = await import('fs/promises')
      await fs.writeFile(options.output, JSON.stringify(result, null, 2))
      console.log(`Simulation result written to ${options.output}`)
    } else {
      console.log(JSON.stringify(result, null, 2))
    }

    // Generate Report UI JSON
    try {
      // Try to import report-ui (may not be available in CLI package)
      const reportUIPath = options.output 
        ? options.output.replace(/[^/]+$/, '../../lib/standard/report-ui.ts')
        : '../../lib/standard/report-ui.ts'
      
      const { generateSimulationReportUI } = await import(reportUIPath).catch(() => null)
      
      if (generateSimulationReportUI) {
        const reportUI = generateSimulationReportUI(result)
        if (options.output) {
          const fs = await import('fs/promises')
          const reportUIOutput = options.output.replace('.json', '-ui.json')
          await fs.writeFile(reportUIOutput, JSON.stringify(reportUI, null, 2))
          console.log(`\n📄 Report UI JSON written to ${reportUIOutput}`)
        }
      }
    } catch (e) {
      // Report UI generation is optional
    }

    // Print human-readable summary
    console.log('\n📊 INSTANT PAYOFF SUMMARY')
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
    console.log(`💰 Cost Savings: $${result.cost_estimate_usd.toFixed(2)}/month`)
    console.log(`⏱️  Engineer Hours Saved: ${result.engineer_hours_saved}/month`)
    console.log(`👀 Manual Reviews Prevented: ${result.prevented_manual_reviews}/month`)
    console.log(`⚖️  Disputes Prevented: ${result.disputes_prevented}/month`)
    console.log(`🔄 Polling Eliminated: ${result.polling_eliminated} patterns`)
    console.log(`📁 Files to Remove: ${result.removable_files.length}`)
    console.log(`📈 ROI: ${result.summary.roi_days} days`)
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  })

program.parse(process.argv)
