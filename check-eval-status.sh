#!/bin/bash
# Quick status checker for evaluation

echo "📊 Evaluation Status Check"
echo ""

# Check if process is running
if ps aux | grep -E "vitest.*redteam|node.*vitest" | grep -v grep > /dev/null; then
    echo "✅ Evaluation is running..."
    echo "   Expected time: ~5 minutes (200 API calls)"
    echo ""
    echo "Progress indicators:"
    ps aux | grep -E "vitest.*redteam|node.*vitest" | grep -v grep | head -1 | awk '{print "   Process: PID " $2 " (CPU: " $3 "%, Memory: " $4 "%)"}'
else
    echo "⏸️  Evaluation is not running"
fi

echo ""

# Check results file
if [ -f "REDTEAM_EVAL_RESULTS.md" ]; then
    lines=$(wc -l < REDTEAM_EVAL_RESULTS.md)
    if [ "$lines" -gt 100 ]; then
        echo "✅ Results file generated! ($lines lines)"
        echo ""
        echo "Summary:"
        grep -A 10 "## Summary" REDTEAM_EVAL_RESULTS.md | head -15
    else
        echo "⏳ Results file exists but not yet populated ($lines lines)"
        echo "   This is normal while evaluation is running"
    fi
else
    echo "⏳ Results file not yet created"
fi

echo ""
echo "To view full results when complete:"
echo "  cat REDTEAM_EVAL_RESULTS.md"
