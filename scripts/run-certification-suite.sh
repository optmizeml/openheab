#!/bin/bash

# Run Certification Suite
# 
# Runs all 30 certification tests and generates report

set -e

echo "=========================================="
echo "Running Certification Suite"
echo "=========================================="
echo ""

# Check if tests file exists
if [ ! -f "tests/certification-suite.test.ts" ]; then
    echo "❌ Test file not found: tests/certification-suite.test.ts"
    exit 1
fi

# Run tests
echo "Running tests..."
npm test tests/certification-suite.test.ts -- --reporter=verbose 2>&1 | tee certification-run.log

echo ""
echo "=========================================="
echo "Test run complete"
echo "=========================================="
echo ""
echo "Check certification-run.log for details"
echo ""
echo "To generate report, run:"
echo "  node scripts/generate-certification-report.js"
