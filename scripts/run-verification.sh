#!/bin/bash

# Run Full Verification
# 
# Executes all verification steps in order

set -e

echo "=========================================="
echo "ExecuteOS Verification Suite"
echo "=========================================="
echo ""

# Step 1: Verify setup
echo "Step 1: Verifying setup..."
./scripts/verify-setup.sh

echo ""
echo "=========================================="
echo ""

# Step 2: Check if server needs to be started
if ! curl -s --max-time 3 http://localhost:3000/api/healthz > /dev/null 2>&1; then
    echo "Step 2: Starting dev server..."
    echo ""
    echo "⚠️  Dev server not running"
    echo ""
    echo "Please start the server in another terminal:"
    echo "  npm run dev"
    echo ""
    echo "Then wait for 'Ready' message and run this script again"
    echo ""
    exit 1
else
    echo "Step 2: ✅ Dev server is running"
fi

echo ""

# Step 3: Health check
echo "Step 3: Running health check..."
HEALTH=$(curl -s http://localhost:3000/api/healthz)
STATUS=$(echo "$HEALTH" | jq -r '.status' 2>/dev/null || echo "error")

if [ "$STATUS" = "ok" ]; then
    echo "   ✅ Health check passed"
    echo ""
    echo "$HEALTH" | jq '.validation' 2>/dev/null || echo "$HEALTH"
else
    echo "   ⚠️  Health check issues:"
    echo "$HEALTH" | jq '.' 2>/dev/null || echo "$HEALTH"
fi

echo ""

# Step 4: Test dev panels
echo "Step 4: Testing dev panels..."
echo ""
echo "Visit these URLs in your browser:"
echo "  - http://localhost:3000/dev/perf"
echo "  - http://localhost:3000/dev/connectors"
echo "  - http://localhost:3000/dev/incidents"
echo ""

# Step 5: Run tests
echo "Step 5: Ready to run tests..."
echo ""
echo "Run certification suite:"
echo "  npm test tests/certification-suite.test.ts"
echo ""
echo "The watchdog will show progress every 5 seconds"
echo ""

echo "=========================================="
echo "Verification Complete"
echo "=========================================="
