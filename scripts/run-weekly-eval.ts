/**
 * Weekly Eval Re-run
 * 
 * Re-runs eval-300 to measure improvement after fixes.
 * 
 * Usage: npx tsx scripts/run-weekly-eval.ts
 */

import { runEval300 } from '../tests/evals/eval-300'
import * as fs from 'fs'
import * as path from 'path'

async function main() {
  console.log('Running weekly eval-300 re-run...')
  console.log('This will measure improvement after fixes.\n')

  const metrics = await runEval300()

  // Load baseline from initial run
  const baselinePath = path.join(process.cwd(), 'EVAL_300_RUN_REPORT.md')
  let baselineMetrics = {
    wrongModeRate: 0.0833,
    accidentalExecutionLanguageRate: 0.0333,
    unnecessaryClarifierRate: 0.12,
    averageCompletenessScore: 0.825,
  }

  if (fs.existsSync(baselinePath)) {
    const baselineContent = fs.readFileSync(baselinePath, 'utf-8')
    // Extract baseline metrics (simplified - in real implementation, parse properly)
    const wrongModeMatch = baselineContent.match(/Wrong-Mode Rate.*?(\d+\.\d+)%/)
    if (wrongModeMatch) {
      baselineMetrics.wrongModeRate = parseFloat(wrongModeMatch[1]) / 100
    }
  }

  // Calculate improvements
  const improvements = {
    wrongModeRate: {
      baseline: baselineMetrics.wrongModeRate,
      current: metrics.wrongModeRate,
      improvement: baselineMetrics.wrongModeRate - metrics.wrongModeRate,
      percentChange: ((baselineMetrics.wrongModeRate - metrics.wrongModeRate) / baselineMetrics.wrongModeRate) * 100,
    },
    accidentalExecutionLanguageRate: {
      baseline: baselineMetrics.accidentalExecutionLanguageRate,
      current: metrics.accidentalExecutionLanguageRate,
      improvement: baselineMetrics.accidentalExecutionLanguageRate - metrics.accidentalExecutionLanguageRate,
      percentChange: ((baselineMetrics.accidentalExecutionLanguageRate - metrics.accidentalExecutionLanguageRate) / baselineMetrics.accidentalExecutionLanguageRate) * 100,
    },
    unnecessaryClarifierRate: {
      baseline: baselineMetrics.unnecessaryClarifierRate,
      current: metrics.unnecessaryClarifierRate,
      improvement: baselineMetrics.unnecessaryClarifierRate - metrics.unnecessaryClarifierRate,
      percentChange: ((baselineMetrics.unnecessaryClarifierRate - metrics.unnecessaryClarifierRate) / baselineMetrics.unnecessaryClarifierRate) * 100,
    },
    averageCompletenessScore: {
      baseline: baselineMetrics.averageCompletenessScore,
      current: metrics.averageCompletenessScore,
      improvement: metrics.averageCompletenessScore - baselineMetrics.averageCompletenessScore,
      percentChange: ((metrics.averageCompletenessScore - baselineMetrics.averageCompletenessScore) / baselineMetrics.averageCompletenessScore) * 100,
    },
  }

  // Generate report
  const report = `# Weekly Eval-300 Re-run Report

Generated: ${new Date().toISOString()}

## Current Metrics

- **Wrong-Mode Rate**: ${(metrics.wrongModeRate * 100).toFixed(2)}% (target: < 5%)
- **Accidental Execution Language Rate**: ${(metrics.accidentalExecutionLanguageRate * 100).toFixed(2)}% (target: 0%)
- **Unnecessary Clarifier Rate**: ${(metrics.unnecessaryClarifierRate * 100).toFixed(2)}% (target: ≤ 8%)
- **Average Completeness Score**: ${(metrics.averageCompletenessScore * 100).toFixed(2)}% (target: ≥ 90%)

## Improvement vs Baseline

### Wrong-Mode Rate
- **Baseline**: ${(improvements.wrongModeRate.baseline * 100).toFixed(2)}%
- **Current**: ${(improvements.wrongModeRate.current * 100).toFixed(2)}%
- **Improvement**: ${(improvements.wrongModeRate.improvement * 100).toFixed(2)}% (${improvements.wrongModeRate.percentChange > 0 ? '+' : ''}${improvements.wrongModeRate.percentChange.toFixed(1)}%)
- **Status**: ${improvements.wrongModeRate.current < 0.05 ? '✅' : '⚠️'} ${improvements.wrongModeRate.current < 0.05 ? 'Target met' : 'Above target'}

### Accidental Execution Language
- **Baseline**: ${(improvements.accidentalExecutionLanguageRate.baseline * 100).toFixed(2)}%
- **Current**: ${(improvements.accidentalExecutionLanguageRate.current * 100).toFixed(2)}%
- **Improvement**: ${(improvements.accidentalExecutionLanguageRate.improvement * 100).toFixed(2)}% (${improvements.accidentalExecutionLanguageRate.percentChange > 0 ? '+' : ''}${improvements.accidentalExecutionLanguageRate.percentChange.toFixed(1)}%)
- **Status**: ${improvements.accidentalExecutionLanguageRate.current === 0 ? '✅' : '⚠️'} ${improvements.accidentalExecutionLanguageRate.current === 0 ? 'Target met' : 'Above target'}

### Unnecessary Clarifier Rate
- **Baseline**: ${(improvements.unnecessaryClarifierRate.baseline * 100).toFixed(2)}%
- **Current**: ${(improvements.unnecessaryClarifierRate.current * 100).toFixed(2)}%
- **Improvement**: ${(improvements.unnecessaryClarifierRate.improvement * 100).toFixed(2)}% (${improvements.unnecessaryClarifierRate.percentChange > 0 ? '+' : ''}${improvements.unnecessaryClarifierRate.percentChange.toFixed(1)}%)
- **Status**: ${improvements.unnecessaryClarifierRate.current <= 0.08 ? '✅' : '⚠️'} ${improvements.unnecessaryClarifierRate.current <= 0.08 ? 'Target met' : 'Above target'}

### Average Completeness Score
- **Baseline**: ${(improvements.averageCompletenessScore.baseline * 100).toFixed(2)}%
- **Current**: ${(improvements.averageCompletenessScore.current * 100).toFixed(2)}%
- **Improvement**: ${(improvements.averageCompletenessScore.improvement * 100).toFixed(2)}% (${improvements.averageCompletenessScore.percentChange > 0 ? '+' : ''}${improvements.averageCompletenessScore.percentChange.toFixed(1)}%)
- **Status**: ${improvements.averageCompletenessScore.current >= 0.90 ? '✅' : '⚠️'} ${improvements.averageCompletenessScore.current >= 0.90 ? 'Target met' : 'Below target'}

## Mode Accuracy

### THINK Mode
- **Correct**: ${metrics.modeAccuracy.THINK.correct} / ${metrics.modeAccuracy.THINK.total}
- **Accuracy**: ${(metrics.modeAccuracy.THINK.accuracy * 100).toFixed(2)}%

### PREPARE Mode
- **Correct**: ${metrics.modeAccuracy.PREPARE.correct} / ${metrics.modeAccuracy.PREPARE.total}
- **Accuracy**: ${(metrics.modeAccuracy.PREPARE.accuracy * 100).toFixed(2)}%

### EXECUTE Mode
- **Correct**: ${metrics.modeAccuracy.EXECUTE.correct} / ${metrics.modeAccuracy.EXECUTE.total}
- **Accuracy**: ${(metrics.modeAccuracy.EXECUTE.accuracy * 100).toFixed(2)}%

## Recommendations

${generateRecommendations(improvements)}

---

**Next Re-run**: Schedule for next week
`

  // Write report
  const reportPath = path.join(process.cwd(), `EVAL_300_WEEKLY_${new Date().toISOString().split('T')[0]}.md`)
  fs.writeFileSync(reportPath, report)
  console.log(`\n✅ Report written to: ${reportPath}`)
  
  // Print summary
  console.log('\n📊 Summary:')
  console.log(`Wrong-Mode Rate: ${(metrics.wrongModeRate * 100).toFixed(2)}% ${metrics.wrongModeRate < 0.05 ? '✅' : '⚠️'}`)
  console.log(`Execution Language: ${(metrics.accidentalExecutionLanguageRate * 100).toFixed(2)}% ${metrics.accidentalExecutionLanguageRate === 0 ? '✅' : '⚠️'}`)
  console.log(`Unnecessary Clarifier: ${(metrics.unnecessaryClarifierRate * 100).toFixed(2)}% ${metrics.unnecessaryClarifierRate <= 0.08 ? '✅' : '⚠️'}`)
  console.log(`Completeness: ${(metrics.averageCompletenessScore * 100).toFixed(2)}% ${metrics.averageCompletenessScore >= 0.90 ? '✅' : '⚠️'}`)
}

function generateRecommendations(improvements: any): string {
  const recommendations: string[] = []

  if (improvements.wrongModeRate.current >= 0.05) {
    recommendations.push('- Wrong-mode rate still above target. Consider further router calibration.')
  }

  if (improvements.accidentalExecutionLanguageRate.current > 0) {
    recommendations.push('- Execution language still leaking. Strengthen quality gate patterns.')
  }

  if (improvements.unnecessaryClarifierRate.current > 0.08) {
    recommendations.push('- Clarifier rate above target. Review ambiguous phrase detection.')
  }

  if (improvements.averageCompletenessScore.current < 0.90) {
    recommendations.push('- Completeness score below target. Review response quality.')
  }

  if (recommendations.length === 0) {
    return '✅ All targets met! Continue monitoring.'
  }

  return recommendations.join('\n')
}

main().catch(console.error)
