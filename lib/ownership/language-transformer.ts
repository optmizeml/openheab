/**
 * PERMANENT OWNERSHIP LAYER - Language Transformation
 * 
 * PHASE 7: Transform technical language to service-oriented language
 */

/**
 * Transform technical verbs to service-oriented language
 */
export function transformLanguage(text: string): string {
  // Remove verbs implying effort
  const replacements: Array<[RegExp, string]> = [
    [/manage/gi, 'handled'],
    [/monitor/gi, 'watching'],
    [/automate/gi, 'handled automatically'],
    [/track/gi, 'watching'],
    [/check/gi, 'already checked'],
    [/verify/gi, 'verified'],
    [/execute/gi, 'handled'],
    [/process/gi, 'processed'],
    [/handle/gi, 'handled'],
    [/watch/gi, 'watching'],
    [/guard/gi, 'protected'],
    [/protect/gi, 'protected'],
    [/detect/gi, 'detected'],
    [/prevent/gi, 'prevented'],
  ]

  let transformed = text

  for (const [pattern, replacement] of replacements) {
    transformed = transformed.replace(pattern, replacement)
  }

  return transformed
}

/**
 * Transform status messages to service language
 */
export function transformStatusMessage(message: string): string {
  const statusMap: Record<string, string> = {
    'Review before action': 'We\'ll handle this unless you want to review',
    'Monitor for changes': 'Already watching this for you',
    'Automated handling': 'Handled automatically',
    'Tracking activity': 'Watching activity',
    'Checking regularly': 'Already checking regularly',
    'Guarding against': 'Protected against',
    'Managing subscriptions': 'Subscriptions handled',
    'Monitoring billing': 'Billing watched',
  }

  return statusMap[message] || transformLanguage(message)
}

/**
 * Transform obligation titles to service language
 */
export function transformObligationTitle(title: string): string {
  return transformLanguage(title)
    .replace(/^Watch /, 'Already watching ')
    .replace(/^Monitor /, 'Already monitoring ')
    .replace(/^Track /, 'Already tracking ')
    .replace(/^Manage /, 'Already handling ')
}
