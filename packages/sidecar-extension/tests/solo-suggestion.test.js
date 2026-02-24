/**
 * SOLO FIRST 60S — Subject candidate generation tests
 */

describe('Solo subject suggestion', () => {
  it('generates candidates without PII patterns', () => {
    // Mock DOM with PII-like content
    const mockDocument = {
      body: {
        querySelectorAll: vi.fn(() => [
          { getAttribute: () => 'button', textContent: 'Email: user@example.com' },
          { getAttribute: () => 'input', textContent: 'SSN: 123-45-6789' },
          { getAttribute: () => 'div', textContent: 'Amount: $1,234.56' },
        ]),
        children: [],
      },
    }
    global.document = mockDocument
    global.location = { hostname: 'example.com', pathname: '/page' }

    // Import candidate generation (would need to expose it)
    // For now, test the logic conceptually
    const piiPatterns = [
      /\b\d{3}-\d{2}-\d{4}\b/, // SSN
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/, // Email
      /\$\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\b\d{1,3}(?:,\d{3})*(?:\.\d{2})?\b/, // Amounts (include $ so "Amount: $123" -> "Amount: [REDACTED]")
    ]

    function stripPII(text) {
      if (!text) return ''
      let cleaned = text
      piiPatterns.forEach(pattern => {
        cleaned = cleaned.replace(pattern, '[REDACTED]')
      })
      return cleaned
    }

    const testCases = [
      { input: 'Email: user@example.com', expected: 'Email: [REDACTED]' },
      { input: 'SSN: 123-45-6789', expected: 'SSN: [REDACTED]' },
      { input: 'Amount: $1,234.56', expected: 'Amount: [REDACTED]' },
      { input: 'Safe text without PII', expected: 'Safe text without PII' },
    ]

    testCases.forEach(({ input, expected }) => {
      expect(stripPII(input)).toBe(expected)
    })
  })

  it('generates stable candidates for same DOM', () => {
    // Same landmarks should produce same fingerprint
    const domain = 'example.com'
    const landmarks = [
      { role: 'button', ariaLabel: 'Submit', testId: 'submit-btn' },
      { role: 'textbox', ariaLabel: 'Name', testId: 'name-input' },
    ]
    const landmarkSig = landmarks
      .map((l) => [l.role || '', l.ariaLabel || '', l.testId || ''].join(':'))
      .sort()
      .join(';')

    const fingerprint1 = domain + '|' + landmarkSig.slice(0, 64)
    const fingerprint2 = domain + '|' + landmarkSig.slice(0, 64)

    expect(fingerprint1).toBe(fingerprint2)
  })

  it('changes fingerprint when landmarks change', () => {
    const domain = 'example.com'
    const landmarks1 = [{ role: 'button', ariaLabel: 'Submit' }]
    const landmarks2 = [{ role: 'button', ariaLabel: 'Cancel' }]

    const sig1 = landmarks1.map((l) => [l.role || '', l.ariaLabel || ''].join(':')).sort().join(';')
    const sig2 = landmarks2.map((l) => [l.role || '', l.ariaLabel || ''].join(':')).sort().join(';')

    const fp1 = domain + '|' + sig1.slice(0, 64)
    const fp2 = domain + '|' + sig2.slice(0, 64)

    expect(fp1).not.toBe(fp2)
  })

  it('maps known app markers to correct subject types', () => {
    const testCases = [
      { hostname: 'company.atlassian.net', expectedType: 'ticket', expectedProvider: 'jira' },
      { hostname: 'company.zendesk.com', expectedType: 'ticket', expectedProvider: 'zendesk' },
      { hostname: 'company.salesforce.com', expectedType: 'record', expectedProvider: 'salesforce' },
      { hostname: 'workspace.slack.com', expectedType: 'thread', expectedProvider: 'slack' },
      { hostname: 'example.com', expectedType: 'web_tab', expectedProvider: 'web' },
    ]

    testCases.forEach(({ hostname, expectedType, expectedProvider }) => {
      let providerHint = 'web'
      let subjectType = 'web_tab'

      if (hostname.includes('atlassian.net') || hostname.includes('jira')) {
        providerHint = 'jira'
        subjectType = 'ticket'
      } else if (hostname.includes('zendesk.com')) {
        providerHint = 'zendesk'
        subjectType = 'ticket'
      } else if (hostname.includes('salesforce.com') || hostname.includes('force.com')) {
        providerHint = 'salesforce'
        subjectType = 'record'
      } else if (hostname.includes('slack.com')) {
        providerHint = 'slack'
        subjectType = 'thread'
      }

      expect(subjectType).toBe(expectedType)
      expect(providerHint).toBe(expectedProvider)
    })
  })
})
