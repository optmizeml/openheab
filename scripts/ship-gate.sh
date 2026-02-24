#!/bin/bash
# Ship Gate Wrapper Script

set -e

echo "🚀 ExecuteOS Ship Gate"
echo "======================"
echo ""

# Run TypeScript ship gate
npx tsx scripts/ship-gate.ts

# Exit with same code
exit $?
