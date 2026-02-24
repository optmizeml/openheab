# Test Matrix

## Test Suites Overview

### 1. Trust Tests (`test:trust`)
**Purpose:** Enforce TRUST-LOCK invariants  
**Location:** `tests/trust/`, `tests/always-on-trust.test.ts`  
**Coverage:**
- THINK mode never triggers execution
- PREPARE mode never triggers execution
- EXECUTE requires explicit intent
- Adapters never invent execution permission
- 20 regression prompts for beta stability

**Run:** `npm run test:trust`

### 2. Contract Tests (`test:contracts`)
**Purpose:** Validate API route contracts  
**Location:** `tests/contracts/`  
**Coverage:**
- Authentication guards reject unauthenticated requests
- Zod validation rejects invalid requests
- Ownership validation rejects unauthorized access
- Rate limiting works correctly
- Consistent error format

**Run:** `npm run test:contracts`

### 3. Boundary Tests (`test:boundaries`)
**Purpose:** Prevent server/client boundary violations  
**Location:** `tests/boundaries/`  
**Coverage:**
- No server-only imports in client components
- Static analysis of import chains
- Build-time safety checks

**Run:** `npm run test:boundaries`

### 4. Certification Tests (`test:cert`)
**Purpose:** Full system certification  
**Location:** `tests/certification-suite*.test.ts`  
**Coverage:**
- End-to-end system behavior
- Phase K expanded tests
- Production readiness checks

**Run:** `npm run test:cert`

### 5. Performance Tests (`test:perf`)
**Purpose:** Performance and cost monitoring  
**Location:** `tests/performance*.test.ts`, `tests/model-router-cost.test.ts`  
**Coverage:**
- Model routing performance
- Cost tracking
- Latency measurements

**Run:** `npm run test:perf`

## Test Execution Order

For CI/CD pipeline:
1. `npm run typecheck` - Type safety
2. `npm run test:boundaries` - Boundary checks (fast)
3. `npm run test:trust` - Trust invariants (fast)
4. `npm run test:contracts` - API contracts (fast)
5. `npm run test:cert` - Full certification (slower)
6. `npm run test:perf` - Performance (optional)
7. `npm run build` - Production build

## Test Coverage Goals

- **Trust Tests:** 100% of TRUST-LOCK invariants
- **Contract Tests:** 100% of new API routes
- **Boundary Tests:** 100% of client components
- **Certification:** Core user flows
- **Performance:** Critical paths

## Regression Prevention

- **Smoke Tests:** Run on every commit
- **Contract Tests:** Run on every PR
- **Boundary Tests:** Run on every build
- **Full Suite:** Run before release
