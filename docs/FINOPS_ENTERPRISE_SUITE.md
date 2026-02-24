# EXECUTIONOS — FINOPS ENTERPRISE SUITE

## Overview

The FinOps Enterprise Suite packages ExecutionOS capabilities into an enterprise-ready "FinOps Guardrails" product that can be deployed in 60 minutes without API keys.

## Core Principles

1. **No API Keys Required**: Uses device sessions for vendor connections
2. **60-Minute Deployment**: Streamlined onboarding wizard
3. **Org-Scoped**: Guarantees and policies at organization level
4. **Delegated Authority**: Role-based approval routing
5. **Audit Ready**: Exportable ledgers and proof packs

## Components

### 1. FinOps Guarantee Pack (`lib/finops/org-guarantees.ts`)

Three default enterprise guarantees:
1. **All invoices collected**: Every vendor invoice portal checked, invoices downloaded monthly
2. **No unapproved renewals**: Detect renewals/trials, notify and require confirm_commit
3. **Subscription waste prevention**: Detect unused/duplicate tools, suggest cancellation

**Key Functions:**
- `createFinOpsGuarantees()`: Create default guarantees for org
- `getOrgGuarantees()`: Get org-scoped guarantees
- `mapGuaranteeToResponsibilities()`: Link guarantees to existing responsibilities

### 2. Onboarding Wizard (`lib/finops/onboarding-wizard.ts`)

4-step wizard:
1. Choose vendors to protect (suggested from email discovery)
2. Connect vendor portals (one-click device login)
3. Set approval policy (thresholds and who can approve)
4. Enable guarantees

**Key Functions:**
- `initializeOnboarding()`: Start onboarding process
- `discoverVendorsFromEmails()`: Discover vendors from email
- `connectVendor()`: Connect vendor portal
- `completeOnboardingStep()`: Complete each step

### 3. Approval Routing (`lib/finops/approval-routing.ts`)

Delegated authority system:
- **Owner/Admin**: Define policy
- **Operator**: Resolve needs_you items
- **Viewer**: Audit only

**Key Functions:**
- `routeApproval()`: Determine who should approve based on amount/risk
- `getUsersByRole()`: Get users with specific role
- `checkEscalation()`: Check if action needs escalation

**Routing Rules:**
- Amount threshold → route to owner
- Low risk → route to operator
- Escalation after X hours → notify owner

### 4. FinOps Dashboard (`components/finops/finops-dashboard.tsx`)

Main dashboard sections:
- **Coverage**: Vendor portals connected
- **Guarantees**: Active/watching/degraded/broken
- **Savings**: Value ledger for org
- **Work Queue**: needs_you items with assignment
- **Audit**: Export links and audit trail

### 5. Exports (`lib/finops/exports.ts`)

Three export types:
1. **Invoice Index CSV**: Vendor, month, amount, file proof link
2. **Renewal Log CSV**: What would renew, what was stopped, approvals
3. **Savings Ledger CSV**: Estimated value, confidence, proof links

**Key Functions:**
- `exportInvoiceIndex()`: Generate invoice index CSV
- `exportRenewalLog()`: Generate renewal log CSV
- `exportSavingsLedger()`: Generate savings ledger CSV

### 6. Deployment Proof Pack (`lib/finops/deployment-proof.ts`)

Auto-generated proof pack after setup:
- Connected vendors list
- Policies set
- Guarantees enabled
- First successful invoice capture proof
- Audit trail link

**Key Functions:**
- `generateDeploymentProofPack()`: Generate proof pack
- `getDeploymentProofPack()`: Retrieve proof pack

## Database Schema

### `finops_guarantee_templates`
Pre-defined enterprise guarantee templates

### `org_finops_config`
Organization FinOps configuration:
- `approval_threshold_amount`: Amount threshold for owner approval
- `auto_cancel_threshold`: Auto-cancel threshold under policy
- `escalation_hours`: Hours before escalation
- `evidence_storage_path`: Where invoices are stored

### `org_vendor_connections`
Track which vendors are protected:
- `vendor_name`, `domain`
- `connected_by_user_id`
- `device_session_id`

### `approval_routing_rules`
Define approval routing:
- `rule_type`: amount_threshold, risk_level, action_type
- `threshold_value`
- `route_to_role`: owner, admin, operator
- `escalation_hours`

### `deployment_proof_packs`
Track deployment completion:
- Connected vendors count
- Policies set count
- Guarantees enabled count
- First invoice captured
- Proof JSON

## API Endpoints

### `/api/org/[id]/finops/setup`
Onboarding wizard endpoints
- `GET`: Initialize onboarding state
- `POST`: Complete step or connect vendor

### `/api/org/[id]/finops`
Main dashboard data
- Coverage, guarantees, savings, work queue

### `/api/org/[id]/finops/exports`
Export endpoints
- Query param `type`: invoices, renewals, savings

### `/api/org/[id]/finops/proof-pack`
Deployment proof pack
- `GET`: Retrieve proof pack
- `POST`: Generate proof pack

## UI Components

### `FinOpsDashboard` (`components/finops/finops-dashboard.tsx`)
Main dashboard with:
- Coverage meter
- Guarantee status summary
- Savings display
- Work queue
- Export links

**Usage:**
```tsx
<FinOpsDashboard organizationId={orgId} userId={userId} />
```

## Integration Points

### Guarantee System Integration
- Uses org-scoped guarantees
- Maps to existing responsibilities/monitors
- Integrates with maintenance engine

### Initiative Engine Integration
- Uses silent execution for automatic repairs
- Detects threats via obligation candidates
- Executes repairs automatically

### Policy Brain Integration
- Respects org-level policies
- Routes approvals based on policy rules
- Escalates when policy thresholds exceeded

## Deployment Flow

1. **Setup**: `/org/[id]/finops/setup`
   - Choose vendors
   - Connect portals
   - Set policies
   - Enable guarantees

2. **Operation**: `/org/[id]/finops`
   - Monitor coverage
   - Review guarantees
   - Handle work queue
   - Export data

3. **Proof**: `/api/org/[id]/finops/proof-pack`
   - Generate proof pack
   - Share internally
   - Stakeholder buy-in

## Done When

A finance operator can:
- Connect 10 vendors in 60 minutes
- Stop unapproved renewals
- Collect invoices continuously
- Export audit trail
- Without any API keys or integration projects
