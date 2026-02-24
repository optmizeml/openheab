/**
 * Regression ban-list test: Prevents reintroduction of legacy execution UI patterns.
 * 
 * This test scans critical files to ensure banned patterns do not reappear.
 * If this test fails, it means legacy code paths have been reintroduced.
 */

import { readFileSync } from 'fs'
import { join } from 'path'
import { describe, it, expect } from 'vitest'

const BANNED_PATTERNS = [
  {
    pattern: /deriveUiState\s*\(/,
    description: 'deriveUiState() - replaced by deriveUIModel()',
    allowedFiles: ['lib/executeos/ui-state.ts'], // Can exist but not imported
  },
  {
    pattern: /<OsPanel/,
    description: '<OsPanel> - replaced by <StateShell>',
    allowedFiles: [],
  },
  {
    pattern: /uiReducer/,
    description: 'uiReducer - replaced by useExecutionUI hook',
    allowedFiles: ['components/executeos/ui-reducer.ts'], // Can exist but not imported
  },
  {
    pattern: /processedEventIds\s*[=:]/,
    description: 'processedEventIds (local) - replaced by EventStore',
    allowedFiles: [], // Should use processedChatEventIds for chat-only
    excludePattern: /processedChatEventIds/, // Allow chat-only variant
  },
  {
    pattern: /missedHeartbeats\s*[=:]/,
    description: 'missedHeartbeats (local) - replaced by UIController',
    allowedFiles: ['lib/executeos/use-execution-ui.ts'], // OK in hook state
  },
  {
    pattern: /setInterval\s*\(/,
    description: 'setInterval() in chat-interface.tsx - watchdogs must be in hook',
    allowedFiles: [],
    fileFilter: (path: string) => path.includes('chat-interface.tsx'),
    excludePattern: /CHAT UI ONLY|NOT EXECUTION|stall guard|Stall guard|chat messages|Execution state watchdogs/, // Allow chat-only timers
  },
]

const CRITICAL_FILES = [
  'components/executeos/chat-interface.tsx',
  'components/executeos/state-shell.tsx',
  'lib/executeos/use-execution-ui.ts',
]

describe('No legacy execution UI patterns', () => {
  for (const banned of BANNED_PATTERNS) {
    it(`should not contain ${banned.description}`, () => {
      const violations: Array<{ file: string; line: number; content: string }> = []

      for (const filePath of CRITICAL_FILES) {
        // Skip if file filter doesn't match
        if (banned.fileFilter && !banned.fileFilter(filePath)) {
          continue
        }

        // Skip if file is in allowed list
        if (banned.allowedFiles.some((allowed) => filePath.includes(allowed))) {
          continue
        }

        try {
          const fullPath = join(process.cwd(), filePath)
          const content = readFileSync(fullPath, 'utf-8')
          const lines = content.split('\n')

          lines.forEach((line, index) => {
            if (banned.pattern.test(line)) {
              // Skip if excludePattern matches in current line (e.g., processedChatEventIds is OK)
              if (banned.excludePattern && banned.excludePattern.test(line)) {
                return
              }
              // Check previous lines for exclusion context (e.g., comment above setInterval)
              if (banned.excludePattern && index > 0) {
                // Check previous 2 lines for exclusion markers
                for (let i = 1; i <= 2 && index - i >= 0; i++) {
                  if (banned.excludePattern.test(lines[index - i])) {
                    return
                  }
                }
              }
              violations.push({
                file: filePath,
                line: index + 1,
                content: line.trim(),
              })
            }
          })
        } catch (error: any) {
          // File doesn't exist, skip
          if (error.code === 'ENOENT') {
            continue
          }
          throw error
        }
      }

      if (violations.length > 0) {
        const violationDetails = violations
          .map((v) => `  ${v.file}:${v.line} - ${v.content}`)
          .join('\n')
        expect.fail(
          `Found ${violations.length} violation(s) of banned pattern "${banned.description}":\n${violationDetails}`
        )
      }
    })
  }

  it('should not import legacy execution UI from chat-interface.tsx', () => {
    const filePath = 'components/executeos/chat-interface.tsx'
    const fullPath = join(process.cwd(), filePath)
    const content = readFileSync(fullPath, 'utf-8')

    const bannedImports = [
      /from\s+['"]@\/lib\/executeos\/ui-state['"]/,
      /from\s+['"]\.\/ui-reducer['"]/,
      /from\s+['"]\.\/os-panel['"]/,
      /import.*deriveUiState/,
      /import.*uiReducer/,
      /import.*OsPanel/,
    ]

    const violations: string[] = []
    bannedImports.forEach((pattern) => {
      if (pattern.test(content)) {
        violations.push(pattern.toString())
      }
    })

    if (violations.length > 0) {
      expect.fail(
        `chat-interface.tsx contains banned imports:\n${violations.map((v) => `  - ${v}`).join('\n')}`
      )
    }
  })

  it('should use uiModel instead of uiState in chat-interface.tsx', () => {
    const filePath = 'components/executeos/chat-interface.tsx'
    const fullPath = join(process.cwd(), filePath)
    const content = readFileSync(fullPath, 'utf-8')

    // Check for uiState references (excluding comments and string literals)
    const uiStatePattern = /\buiState\b(?!\s*[:=])/g
    const lines = content.split('\n')
    const violations: Array<{ line: number; content: string }> = []

    lines.forEach((line, index) => {
      // Skip comments and string literals
      if (line.trim().startsWith('//') || line.includes('//')) {
        const beforeComment = line.split('//')[0]
        if (uiStatePattern.test(beforeComment)) {
          violations.push({ line: index + 1, content: line.trim() })
        }
      } else if (uiStatePattern.test(line)) {
        violations.push({ line: index + 1, content: line.trim() })
      }
    })

    if (violations.length > 0) {
      const violationDetails = violations
        .map((v) => `  Line ${v.line}: ${v.content}`)
        .join('\n')
      expect.fail(
        `Found ${violations.length} reference(s) to uiState (should use uiModel):\n${violationDetails}`
      )
    }
  })
})
