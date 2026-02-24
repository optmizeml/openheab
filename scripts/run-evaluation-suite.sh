#!/bin/bash

# Run Evaluation Suite
# PHASE H: Quality & Self-Improvement

set -e

echo "=========================================="
echo "Running Evaluation Suite"
echo "=========================================="
echo ""

# Check if dev server is running
if ! curl -s --max-time 2 http://localhost:3000/api/healthz > /dev/null 2>&1; then
    echo "⚠️  Dev server not running"
    echo "   Start with: npm run dev"
    echo ""
    echo "   Or run tests directly:"
    echo "   npm test tests/master-implementation.test.ts"
    exit 1
fi

echo "✅ Dev server is running"
echo ""

# Run evaluation suite tests
echo "Running evaluation suite..."
echo ""

npm test tests/master-implementation.test.ts -- --reporter=verbose

echo ""
echo "=========================================="
echo "✅ Evaluation suite complete"
echo "=========================================="
echo ""
echo "Next steps:"
echo "  1. Review test results above"
echo "  2. Check for any failures"
echo "  3. Run full suite: npm test tests/master-implementation.test.ts"
echo "  4. Check evaluation reports in database"
