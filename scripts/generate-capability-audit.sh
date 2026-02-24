#!/bin/bash
# Capability Coverage Report Generator
# 
# Usage: ./scripts/generate-capability-audit.sh [output-file]

OUTPUT_FILE="${1:-docs/CAPABILITY_COVERAGE_REPORT.md}"

echo "Generating capability coverage report..."
echo "Output: $OUTPUT_FILE"

# Run the TypeScript generator
npx tsx scripts/generate-capability-audit.ts . "$OUTPUT_FILE"

echo ""
echo "✅ Report generated: $OUTPUT_FILE"
