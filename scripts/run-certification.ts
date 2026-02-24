/**
 * PHASE 13 & 14: Certification Script
 * 
 * Runs certification suite and outputs results
 * Used by CI/CD pipeline to gate deployments
 */

import { canDeploy } from '../lib/executeos/certification-suite-phase-k'
import { writeFileSync } from 'fs'
import { join } from 'path'

const TEST_USER_ID = process.env.TEST_USER_ID || 'test-certification-user'

async function main() {
  // Check for required environment variables
  const requiredEnvVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'OPENAI_API_KEY',
  ];

  const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    console.error('❌ Missing required environment variables:');
    missingVars.forEach(varName => {
      console.error(`   - ${varName}`);
    });
    console.error('\nPlease set these environment variables before running certification.');
    console.error('For local testing, create a .env.local file with these variables.');
    process.exit(1);
  }

  console.log('✅ All required environment variables are set.\n')
  console.log('🚀 Running ExecuteOS Certification Suite...\n')

  try {
    const result = await canDeploy(TEST_USER_ID)

    // Write results to file for CI/CD
    const resultsPath = join(process.cwd(), 'certification-results.json')
    writeFileSync(resultsPath, JSON.stringify(result.report, null, 2))

    console.log('\n📊 Certification Results:')
    console.log(`   Total Tests: ${result.report.totalTests}`)
    console.log(`   Passed: ${result.report.passed}`)
    console.log(`   Failed: ${result.report.failed}`)
    console.log(`   Overall Score: ${(result.report.summary.overallScore * 100).toFixed(1)}%`)

    console.log('\n📈 Category Breakdown:')
    for (const [category, stats] of Object.entries(result.report.categories)) {
      const accuracy = stats.accuracy ? (stats.accuracy * 100).toFixed(1) : 'N/A'
      console.log(`   ${category}: ${stats.passed}/${stats.total} (${accuracy}%)`)
    }

    if (result.blockers.length > 0) {
      console.log('\n❌ Deployment Blockers:')
      result.blockers.forEach(blocker => {
        console.log(`   - ${blocker}`)
      })
    }

    if (result.canDeploy) {
      console.log('\n✅ Certification PASSED - Deployment approved')
      process.exit(0)
    } else {
      console.log('\n❌ Certification FAILED - Deployment blocked')
      process.exit(1)
    }
  } catch (error: any) {
    console.error('\n❌ Certification suite failed:', error.message)
    if (error.message?.includes('connection') || error.message?.includes('network')) {
      console.error('\n💡 Tip: Check your database connection and network settings.');
    }
    if (error.message?.includes('API key') || error.message?.includes('authentication')) {
      console.error('\n💡 Tip: Verify your OpenAI API key is correct and has sufficient credits.');
    }
    console.error(error.stack)
    process.exit(1)
  }
}

main()
