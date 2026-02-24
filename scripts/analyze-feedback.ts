/**
 * Analyze Feedback Script
 * 
 * Weekly job to analyze user feedback and generate recommendations.
 * 
 * Usage: npx tsx scripts/analyze-feedback.ts
 */

import { analyzeFeedbackPatterns } from '../lib/executeos/feedback-loop'
import * as fs from 'fs'
import * as path from 'path'

async function main() {
  console.log('Analyzing user feedback patterns...\n')

  const analysis = await analyzeFeedbackPatterns()

  // Generate report
  const report = `# Feedback Analysis Report

Generated: ${new Date().toISOString()}

## Overall Sentiment

- **Positive Rate**: ${(analysis.overallSentiment * 100).toFixed(1)}%
- **Status**: ${analysis.overallSentiment >= 0.8 ? '✅ Excellent' : analysis.overallSentiment >= 0.6 ? '⚠️ Good' : '❌ Needs Improvement'}

## Top 10 Failure Patterns

${analysis.topFailurePatterns.length === 0 
  ? 'No negative feedback patterns found. ✅'
  : analysis.topFailurePatterns.map((pattern, i) => `
### ${i + 1}. ${pattern.pattern}

**Count**: ${pattern.count} occurrences
**Recommended Fix**: ${pattern.recommendedFix}

**Examples**:
${pattern.examples.map(ex => `- "${ex}..."`).join('\n')}
`).join('\n')}

## Recommendations

${generateRecommendations(analysis)}

---

**Next Analysis**: Schedule for next week
`

  // Write report
  const reportPath = path.join(process.cwd(), `FEEDBACK_ANALYSIS_${new Date().toISOString().split('T')[0]}.md`)
  fs.writeFileSync(reportPath, report)
  console.log(`✅ Report written to: ${reportPath}`)

  // Print summary
  console.log('\n📊 Summary:')
  console.log(`Overall Sentiment: ${(analysis.overallSentiment * 100).toFixed(1)}%`)
  console.log(`Top Failure Patterns: ${analysis.topFailurePatterns.length}`)
  
  if (analysis.topFailurePatterns.length > 0) {
    console.log('\nTop 3 Patterns:')
    analysis.topFailurePatterns.slice(0, 3).forEach((p, i) => {
      console.log(`  ${i + 1}. ${p.pattern} (${p.count} occurrences)`)
    })
  }
}

function generateRecommendations(analysis: any): string {
  const recommendations: string[] = []

  if (analysis.overallSentiment < 0.6) {
    recommendations.push('- ⚠️ Overall sentiment is low. Review top failure patterns and prioritize fixes.')
  }

  if (analysis.topFailurePatterns.length > 0) {
    const topPattern = analysis.topFailurePatterns[0]
    recommendations.push(`- 🔴 Top issue: ${topPattern.pattern} (${topPattern.count} occurrences) - ${topPattern.recommendedFix}`)
  }

  if (analysis.topFailurePatterns.some((p: any) => p.pattern === 'unintended_execution')) {
    recommendations.push('- 🚨 CRITICAL: Unintended execution detected. Strengthen execution guards immediately.')
  }

  if (recommendations.length === 0) {
    return '✅ No critical issues found. Continue monitoring.'
  }

  return recommendations.join('\n')
}

main().catch(console.error)
