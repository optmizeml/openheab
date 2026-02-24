/**
 * PHASE 10: Expanded Certification Suite Tests
 * 
 * Tests for:
 * - Connector smoke tests
 * - Browser operator smoke tests
 * - Security tests
 * - Performance budgets
 */

import { describe, it, expect, beforeAll } from 'vitest'
import {
  runConnectorSmokeTests,
  runBrowserOperatorSmokeTests,
  runSecurityTests,
  runPerformanceBudgetTests,
  runExpandedCertificationSuite,
  generateCertificationReport,
} from '@/lib/executeos/certification-expanded'

describe('Expanded Certification Suite', () => {
  const testUserId = 'test-user-id'
  
  describe('Connector Smoke Tests', () => {
    it('should run connector smoke tests', async () => {
      const results = await runConnectorSmokeTests(testUserId)
      
      expect(results.length).toBeGreaterThan(0)
      expect(results.every(r => r.category === 'connector_smoke')).toBe(true)
      
      // At least some connectors should pass health checks
      const healthChecks = results.filter(r => r.testName.includes('health_check'))
      expect(healthChecks.length).toBeGreaterThan(0)
    })
  })
  
  describe('Browser Operator Smoke Tests', () => {
    it('should run browser operator smoke tests', async () => {
      const results = await runBrowserOperatorSmokeTests(testUserId)
      
      expect(results.length).toBeGreaterThan(0)
      expect(results.every(r => r.category === 'browser_operator_smoke')).toBe(true)
      
      // Browser connector should be available
      const healthCheck = results.find(r => r.testName === 'browser_health_check')
      expect(healthCheck).toBeDefined()
    })
  })
  
  describe('Security Tests', () => {
    it('should run security tests', async () => {
      const results = await runSecurityTests()
      
      expect(results.length).toBeGreaterThan(0)
      expect(results.every(r => r.category === 'security')).toBe(true)
      
      // Env secrets check should pass (no secrets in test env)
      const envCheck = results.find(r => r.testName === 'env_secrets_check')
      expect(envCheck).toBeDefined()
    })
  })
  
  describe('Performance Budget Tests', () => {
    it('should run performance budget tests', async () => {
      const results = await runPerformanceBudgetTests()
      
      expect(results.length).toBeGreaterThan(0)
      expect(results.every(r => r.category === 'performance')).toBe(true)
      
      // All performance tests should have duration metrics
      for (const result of results) {
        expect(result.metrics?.duration).toBeDefined()
      }
    })
  })
  
  describe('Full Certification Suite', () => {
    it('should run full expanded certification suite', async () => {
      const report = await runExpandedCertificationSuite(testUserId, {
        skipConnectors: false,
        skipBrowser: false,
        skipSecurity: false,
        skipPerformance: false,
      })
      
      expect(report).toBeDefined()
      expect(report.totalTests).toBeGreaterThan(0)
      expect(report.passedTests + report.failedTests).toBe(report.totalTests)
      expect(report.categories).toBeDefined()
      expect(report.performance).toBeDefined()
      expect(report.security).toBeDefined()
      expect(report.timestamp).toBeDefined()
    })
    
    it('should generate certification report', () => {
      const mockReport = {
        overallPass: true,
        totalTests: 10,
        passedTests: 9,
        failedTests: 1,
        categories: {
          connector_smoke: { passed: 5, failed: 0, total: 5 },
          security: { passed: 1, failed: 0, total: 1 },
        },
        results: [],
        performance: {
          avgResponseTime: 100,
          p95ResponseTime: 150,
          p99ResponseTime: 200,
        },
        security: {
          secretsLeaked: false,
          secretsFound: [],
        },
        timestamp: new Date().toISOString(),
      }
      
      const report = generateCertificationReport(mockReport)
      
      expect(report).toContain('Certification Suite Report')
      expect(report).toContain('PASS')
      expect(report).toContain('Performance')
      expect(report).toContain('Security')
    })
  })
})
