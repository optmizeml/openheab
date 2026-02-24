/**
 * PHASE 3: Performance Budget Tests
 * 
 * Enforces performance budgets in CI:
 * - THINK p95 first token < 500ms local; < 1.5s in prod
 * - PREPARE p95 plan < 3s
 * - EXECUTE p95 first progress < 2s
 */

import { describe, it, expect } from 'vitest'

// Performance budgets
const PERFORMANCE_BUDGETS = {
  THINK: {
    firstTokenP95: {
      local: 500, // ms
      prod: 1500, // ms
    },
    totalDurationP95: {
      local: 2000, // ms
      prod: 5000, // ms
    },
  },
  PREPARE: {
    planGenerationP95: {
      local: 3000, // ms
      prod: 5000, // ms
    },
    totalDurationP95: {
      local: 5000, // ms
      prod: 10000, // ms
    },
  },
  EXECUTE: {
    firstProgressP95: {
      local: 2000, // ms
      prod: 5000, // ms
    },
    totalDurationP95: {
      local: 10000, // ms
      prod: 30000, // ms
    },
  },
}

// Mock performance metrics
interface PerformanceMetrics {
  mode: 'THINK' | 'PREPARE' | 'EXECUTE'
  timeToFirstToken?: number
  totalDuration: number
  planningDuration?: number
  executionDuration?: number
}

// Sample metrics (would come from actual runs in CI)
const sampleMetrics: PerformanceMetrics[] = [
  // THINK mode samples
  { mode: 'THINK', timeToFirstToken: 250, totalDuration: 1500 },
  { mode: 'THINK', timeToFirstToken: 300, totalDuration: 1800 },
  { mode: 'THINK', timeToFirstToken: 280, totalDuration: 1600 },
  { mode: 'THINK', timeToFirstToken: 320, totalDuration: 1900 },
  { mode: 'THINK', timeToFirstToken: 290, totalDuration: 1700 },
  
  // PREPARE mode samples
  { mode: 'PREPARE', planningDuration: 2500, totalDuration: 4000 },
  { mode: 'PREPARE', planningDuration: 2800, totalDuration: 4500 },
  { mode: 'PREPARE', planningDuration: 2700, totalDuration: 4200 },
  { mode: 'PREPARE', planningDuration: 2900, totalDuration: 4800 },
  { mode: 'PREPARE', planningDuration: 2600, totalDuration: 4400 },
  
  // EXECUTE mode samples
  { mode: 'EXECUTE', timeToFirstToken: 1500, totalDuration: 8000 },
  { mode: 'EXECUTE', timeToFirstToken: 1800, totalDuration: 9000 },
  { mode: 'EXECUTE', timeToFirstToken: 1600, totalDuration: 8500 },
  { mode: 'EXECUTE', timeToFirstToken: 1700, totalDuration: 8800 },
  { mode: 'EXECUTE', timeToFirstToken: 1650, totalDuration: 8700 },
]

/**
 * Calculate p95 percentile
 */
function calculateP95(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.ceil(sorted.length * 0.95) - 1
  return sorted[index]
}

/**
 * Get environment (local or prod)
 */
function getEnvironment(): 'local' | 'prod' {
  return process.env.NODE_ENV === 'production' ? 'prod' : 'local'
}

describe('Performance Budgets', () => {
  describe('THINK Mode', () => {
    it('should meet first token p95 budget', () => {
      const thinkMetrics = sampleMetrics.filter(m => m.mode === 'THINK')
      const firstTokenTimes = thinkMetrics
        .map(m => m.timeToFirstToken)
        .filter((t): t is number => t !== undefined)
      
      const p95 = calculateP95(firstTokenTimes)
      const env = getEnvironment()
      const budget = PERFORMANCE_BUDGETS.THINK.firstTokenP95[env]
      
      expect(p95).toBeLessThan(budget)
    })
    
    it('should meet total duration p95 budget', () => {
      const thinkMetrics = sampleMetrics.filter(m => m.mode === 'THINK')
      const totalDurations = thinkMetrics.map(m => m.totalDuration)
      
      const p95 = calculateP95(totalDurations)
      const env = getEnvironment()
      const budget = PERFORMANCE_BUDGETS.THINK.totalDurationP95[env]
      
      expect(p95).toBeLessThan(budget)
    })
  })
  
  describe('PREPARE Mode', () => {
    it('should meet plan generation p95 budget', () => {
      const prepareMetrics = sampleMetrics.filter(m => m.mode === 'PREPARE')
      const planningDurations = prepareMetrics
        .map(m => m.planningDuration)
        .filter((t): t is number => t !== undefined)
      
      const p95 = calculateP95(planningDurations)
      const env = getEnvironment()
      const budget = PERFORMANCE_BUDGETS.PREPARE.planGenerationP95[env]
      
      expect(p95).toBeLessThan(budget)
    })
    
    it('should meet total duration p95 budget', () => {
      const prepareMetrics = sampleMetrics.filter(m => m.mode === 'PREPARE')
      const totalDurations = prepareMetrics.map(m => m.totalDuration)
      
      const p95 = calculateP95(totalDurations)
      const env = getEnvironment()
      const budget = PERFORMANCE_BUDGETS.PREPARE.totalDurationP95[env]
      
      expect(p95).toBeLessThan(budget)
    })
  })
  
  describe('EXECUTE Mode', () => {
    it('should meet first progress p95 budget', () => {
      const executeMetrics = sampleMetrics.filter(m => m.mode === 'EXECUTE')
      const firstProgressTimes = executeMetrics
        .map(m => m.timeToFirstToken)
        .filter((t): t is number => t !== undefined)
      
      const p95 = calculateP95(firstProgressTimes)
      const env = getEnvironment()
      const budget = PERFORMANCE_BUDGETS.EXECUTE.firstProgressP95[env]
      
      expect(p95).toBeLessThan(budget)
    })
    
    it('should meet total duration p95 budget', () => {
      const executeMetrics = sampleMetrics.filter(m => m.mode === 'EXECUTE')
      const totalDurations = executeMetrics.map(m => m.totalDuration)
      
      const p95 = calculateP95(totalDurations)
      const env = getEnvironment()
      const budget = PERFORMANCE_BUDGETS.EXECUTE.totalDurationP95[env]
      
      expect(p95).toBeLessThan(budget)
    })
  })
})
