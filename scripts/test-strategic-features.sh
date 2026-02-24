#!/bin/bash

# Test Strategic Features Script
# This script helps verify all strategic trust & safety features

echo "🧪 Testing ExecuteOS Strategic Features"
echo "========================================"
echo ""

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if dev server is running
echo "📋 Prerequisites Check:"
echo "----------------------"

if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null ; then
    echo -e "${GREEN}✅${NC} Dev server is running on port 3000"
else
    echo -e "${RED}❌${NC} Dev server is NOT running"
    echo "   Start it with: npm run dev"
    exit 1
fi

echo ""
echo "📝 Manual Testing Checklist:"
echo "============================="
echo ""
echo "1. GLOBAL KILL SWITCH"
echo "   - Create 2-3 goals and start them"
echo "   - Go to homepage (/)"
echo "   - Verify 'Stop All (X)' button appears"
echo "   - Click button and confirm"
echo "   - Verify all goals are paused"
echo ""
echo "2. NEXT ACTION PREVIEW"
echo "   - Create a GET_CLIENTS goal with leads"
echo "   - Start the goal"
echo "   - Go to goal execution page (/goals/[id])"
echo "   - Verify 'Next Actions' card appears above Execution Queue"
echo "   - Verify it shows next 1-3 actions with risk labels"
echo "   - Verify 'Cancel' button works (if present)"
echo ""
echo "3. EXECUTION HEALTH"
echo "   - Go to any goal execution page"
echo "   - Verify 'Execution Health' card appears above Metrics"
echo "   - Verify it shows: success rate, tasks completed/blocked, avg time, active goals"
echo "   - Verify success rate badge color matches percentage"
echo ""
echo "4. RISK LABELS"
echo "   - Go to goal execution page with running goal"
echo "   - Scroll to Execution Queue"
echo "   - Verify each step shows risk label (🟢🟡🔴)"
echo "   - Verify text label appears: '🟢 Auto', '🟡 Approval required', or '🔴 Explicit confirmation'"
echo ""
echo "5. 5-SECOND FIRST EXECUTION"
echo "   - Create a new goal"
echo "   - Click 'Start'"
echo "   - Immediately navigate to goal page"
echo "   - Start timer"
echo "   - Verify 'Starting...' event appears within 1 second"
echo "   - Verify first action appears within 5 seconds"
echo ""
echo "6. INTEGRATION TEST"
echo "   - Test full flow: create → start → view → stop → resume"
echo "   - Verify all features work together"
echo "   - Verify no dead ends"
echo "   - Verify every block has a CTA"
echo ""
echo -e "${YELLOW}⚠️  Note:${NC} These tests require manual verification"
echo "   See TEST_STRATEGIC_FEATURES.md for detailed instructions"
echo ""
echo "✅ Test script complete!"
echo "   Run the manual tests above to verify all features"
