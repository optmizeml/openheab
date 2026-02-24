# EXECUTIONOS — PROTOCOL / STANDARDIZATION ENGINE

## Overview

The Protocol/Standardization Engine turns ExecutionOS into an operational standard. Organizations can become compliant with standardized protocols, generate certifiable proof packs, and trust each other's operational assurance levels without manual explanation.

## Core Principles

1. **Standardized Protocols**: Pre-defined operational assurance protocols
2. **Compliance Checking**: Automated compliance validation
3. **Certifiable Proof**: Shareable proof packs with evidence
4. **Vendor Modules**: Executable assurance packaging for vendors
5. **Auto-Enrollment**: Automatic setup when enrolling in protocols
6. **Trust Through Compliance**: Companies trust each other based on protocol compliance

## Components

### 1. ProtocolSpec Model (`lib/protocol/protocol-spec.ts`)

Standardized protocol definitions:
- `name`: Protocol name (e.g., "FinOps Protocol")
- `version`: Protocol version
- `category`: finops, support, compliance, revenue, operations
- `requiredGuarantees`: Array of required guarantee types
- `requiredCommitments`: Array of required commitment types
- `requiredVerificationStrategiesCount`: Minimum verification strategies
- `requiredEvidenceTypes`: Required evidence types
- `requiredSLAEvents`: Required SLA event types
- `requiredAuditFields`: Required audit fields

**Key Functions:**
- `getActiveProtocolSpecs()`: Get all active protocols
- `getProtocolSpec()`: Get specific protocol
- `createProtocolSpec()`: Create new protocol (system only)

### 2. Compliance Checker (`lib/protocol/compliance-checker.ts`)

Checks organization compliance with protocols:
- Validates required guarantees exist and are active
- Validates required commitments exist and are healthy
- Validates verification strategies count met
- Validates evidence types available
- Validates SLA events emitted
- Validates audit fields available
- Calculates compliance score (0-100)
- Determines status (compliant, partially_compliant, not_compliant)

**Key Functions:**
- `checkProtocolCompliance()`: Main compliance check function
- `checkRequiredGuarantees()`: Validate guarantees
- `checkRequiredCommitments()`: Validate commitments
- `checkVerificationStrategies()`: Validate verification count
- `checkEvidenceTypes()`: Validate evidence
- `checkSLAEvents()`: Validate SLA events
- `checkAuditFields()`: Validate audit fields

### 3. Protocol Proof Pack (`lib/protocol/proof-pack.ts`)

Certifiable proof packs with protocol compliance:
- Includes compliance checklist results
- Includes last 30 days compliance evidence summary
- Includes run immutability references
- Includes audit export checksum
- Generates shareable "Assurance Report" PDF

**Key Functions:**
- `generateProtocolProofPack()`: Generate proof pack
- `gatherComplianceEvidence()`: Gather evidence summary
- `getImmutabilityReferences()`: Get immutable run references
- `generateAuditChecksum()`: Generate audit checksum
- `generateAssuranceReportPDF()`: Generate PDF report

### 4. Vendor Module System (`lib/protocol/vendor-module.ts`)

Executable assurance packaging for vendors:
- `domainFingerprint`: Hashed domain identifier
- `moduleCategory`: billing, support, subscription, compliance, other
- `supportedProtocols`: Array of supported protocol IDs
- `playbooks`: Array of playbook definitions
- `commitmentsTemplates`: Templates for commitments
- `followupTemplates`: Templates for follow-ups
- `verificationTemplates`: Templates for verification
- `reliabilityTierRequirement`: stable, moderate, unstable

**Key Functions:**
- `getVendorModule()`: Get module by domain
- `upsertVendorModule()`: Create or update module
- `applyVendorModule()`: Apply module to organization

### 5. Auto-Enrollment (`lib/protocol/auto-enrollment.ts`)

Automatic setup when enrolling in protocols:
- Creates required commitments
- Creates required guarantees
- Sets monitoring schedules
- Sets authority routing defaults
- Begins tracking compliance daily

**Key Functions:**
- `enrollOrganizationInProtocol()`: Enroll organization
- `createRequiredCommitments()`: Create commitments
- `createRequiredGuarantees()`: Create guarantees
- `setMonitoringSchedules()`: Set schedules
- `setAuthorityRoutingDefaults()`: Set defaults

### 6. UI Component (`components/protocol/compliance-status.tsx`)

Shows compliance status:
- "You are compliant with [Protocol] v1"
- Shows compliant / partial / missing requirements
- Shows what's missing (connect vendor / set policy / confirm authority)
- One-click fixes (recheck, generate proof pack)

## Database Schema

### `protocol_specs`
Standardized protocol definitions:
- Name, version, category
- Required guarantees, commitments, verification strategies
- Required evidence types, SLA events, audit fields
- Enforcement rules JSON

### `protocol_compliance_reports`
Compliance tracking:
- Organization, protocol spec
- Status (compliant, partially_compliant, not_compliant)
- Missing items, risk notes
- Compliance score, details
- Proof pack URI

### `organization_protocol_enrollments`
Protocol enrollments:
- Organization, protocol spec
- Enrollment config
- Status (active, paused, withdrawn)

### `vendor_modules`
Vendor assurance modules:
- Domain fingerprint
- Module category
- Supported protocols
- Playbooks, templates
- Reliability tier requirement

### `protocol_proof_packs`
Extended proof packs:
- Compliance report link
- Checklist results
- Evidence summary
- Immutability references
- Audit checksum
- PDF report URI

## API Endpoints

### `/api/protocol/specs`
Get active protocol specs:
- `GET`: List all active protocols (optionally filtered by category)

### `/api/org/[id]/protocols/compliance`
Compliance API:
- `GET`: Get compliance reports (all or specific protocol)
- `POST`: Check compliance, generate proof pack, enroll in protocol

### `/api/cron/protocol-compliance`
CRON job:
- Checks compliance for all active enrollments
- Updates compliance reports

## Default Protocols

1. **FinOps Protocol v1.0**
   - Required guarantees: invoice_collection, renewal_control, waste_prevention
   - Required commitments: monthly_invoice, renewal_notification
   - 3 verification strategies
   - Evidence: invoice, renewal_decision, cancellation
   - SLA events: RunCompleted, ManualAssistRequired

2. **Invoice Assurance Protocol v1.0**
   - Required guarantee: invoice_collection
   - Required commitment: monthly_invoice
   - 1 verification strategy
   - Evidence: invoice
   - SLA events: RunCompleted

3. **Renewal Safety Protocol v1.0**
   - Required guarantee: renewal_control
   - Required commitment: renewal_notification
   - 1 verification strategy
   - Evidence: renewal_decision, cancellation
   - SLA events: RunCompleted

## Integration Points

### Compliance Integration
- Checks guarantees from Guarantee System
- Checks commitments from Commitment Ownership Engine
- Checks evidence from Proof Anchors
- Checks SLA events from SLA Events system

### Auto-Enrollment Integration
- Creates commitments via Commitment Model
- Creates guarantees via Guarantee System
- Links commitments to guarantees

### Proof Pack Integration
- Gathers evidence from multiple sources
- References immutable runs
- Generates audit checksums

## Workflow

1. **Enrollment**: Organization enrolls in protocol
2. **Auto-Setup**: System creates required commitments and guarantees
3. **Compliance Check**: System checks compliance periodically
4. **Report Generation**: Compliance report generated
5. **Proof Pack**: Certifiable proof pack generated
6. **Sharing**: Organization shares proof pack with partners

## Example Flow

1. **Enrollment**: Company enrolls in "FinOps Protocol v1.0"
2. **Auto-Setup**: System creates:
   - Invoice collection guarantee
   - Renewal control guarantee
   - Monthly invoice commitment
   - Renewal notification commitment
3. **Compliance Check**: System checks:
   - Guarantees exist and are active ✓
   - Commitments exist and are healthy ✓
   - Verification strategies count met ✓
   - Evidence types available ✓
   - SLA events emitted ✓
   - Audit fields available ✓
4. **Status**: "Compliant" (100% score)
5. **Proof Pack**: Generated with evidence summary
6. **Sharing**: Company shares proof pack with vendor/partner
7. **Trust**: Partner trusts operational assurance level

## Done When

A company can show a protocol compliance report and another company instantly trusts their operational assurance level without manual explanation.
