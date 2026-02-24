/**
 * PHASE 1: Run Migration Verification
 * 
 * Verifies migrations 070-075 are applied correctly
 */

import { validateSchemaAtBoot } from '../lib/executeos/migration-verification'

async function main() {
  // Check for required environment variables
  const requiredEnvVars = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  ];

  const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

  if (missingVars.length > 0) {
    console.error('❌ Missing required environment variables:');
    missingVars.forEach(varName => {
      console.error(`   - ${varName}`);
    });
    console.error('\nPlease set these environment variables before running migration verification.');
    console.error('For local testing, create a .env.local file with these variables.');
    console.error('\nExample .env.local:');
    console.error('NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co');
    console.error('NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key');
    process.exit(1);
  }

  console.log('✅ All required environment variables are set.\n')
  console.log('🔍 Verifying migrations 070-075...\n')

  try {
    const result = await validateSchemaAtBoot()

    if (result.passed) {
      console.log('✅ Schema validation PASSED\n')
      console.log('Migration Verification Results:')
      result.verifications.forEach(v => {
        if (v.verified) {
          console.log(`  ✅ ${v.migration}`)
        } else {
          console.log(`  ❌ ${v.migration}`)
          if (v.errors) {
            v.errors.forEach(e => console.log(`     - ${e}`))
          }
        }
      })
      console.log('\n✅ All migrations verified successfully')
      process.exit(0)
    } else {
      console.error('❌ Schema validation FAILED\n')
      result.verifications.forEach(v => {
        if (!v.verified) {
          console.error(`  ❌ ${v.migration}`)
          if (v.errors) {
            v.errors.forEach(e => console.error(`     - ${e}`))
          }
        }
      })
      if (result.schema.overall === 'fail') {
        console.error('\nSchema Errors:')
        result.schema.errors.forEach(e => console.error(`  - ${e}`))
      }
      console.error('\n💡 Tip: Run migrations with: supabase migration up')
      process.exit(1)
    }
  } catch (error: any) {
    console.error('❌ Migration verification failed:', error.message)
    if (error.message?.includes('connection') || error.message?.includes('network')) {
      console.error('\n💡 Tip: Check your database connection and network settings.');
    }
    if (error.message?.includes('authentication') || error.message?.includes('permission')) {
      console.error('\n💡 Tip: Verify your Supabase credentials are correct.');
    }
    console.error(error.stack)
    process.exit(1)
  }
}

main()
