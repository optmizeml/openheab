/**
 * DEFAULT DEPENDENCY LAYER — Engine Delete Detector
 * 
 * SECTION 3: Static analysis helper that tells integrators what code they can delete.
 * 
 * This is not analytics.
 * This is a migration assistant.
 */

export interface WorkflowAnalysis {
  workflowType: string
  pollingJobs: number
  reconciliationLogic: boolean
  retryLogic: boolean
  disputeHandling: boolean
  eventualConsistencyHandlers: boolean
}

export interface DeletionRecommendation {
  estimatedLinesRemoved: number
  systemsReplaced: string[]
  cronJobsRemovable: number
  functionsToDelete: string[]
  modulesToDelete: string[]
  migrationSteps: string[]
  confidence: 'high' | 'medium' | 'low'
}

/**
 * SECTION 3: Analyze workflow and recommend deletions.
 * 
 * Input:
 * - workflow type
 * - number of polling jobs
 * - reconciliation logic present
 * 
 * Output:
 * - estimated_lines_removed
 * - systems_replaced
 * - cron_jobs_removable
 */
export function analyzeWorkflowForDeletion(
  analysis: WorkflowAnalysis
): DeletionRecommendation {
  const systemsReplaced: string[] = []
  const functionsToDelete: string[] = []
  const modulesToDelete: string[] = []
  const migrationSteps: string[] = []
  let estimatedLinesRemoved = 0
  let cronJobsRemovable = 0
  let confidence: 'high' | 'medium' | 'low' = 'medium'

  // Base deletions for any workflow
  if (analysis.pollingJobs > 0) {
    systemsReplaced.push('Polling System')
    cronJobsRemovable += analysis.pollingJobs
    functionsToDelete.push('pollForUpdates()', 'checkStatus()', 'refreshState()')
    estimatedLinesRemoved += analysis.pollingJobs * 50 // ~50 lines per polling job
    migrationSteps.push(`Remove ${analysis.pollingJobs} polling job(s) - replaced by SSE subscription`)
  }

  if (analysis.reconciliationLogic) {
    systemsReplaced.push('Reconciliation Engine')
    functionsToDelete.push('reconcileState()', 'syncWithExternal()', 'resolveConflicts()')
    modulesToDelete.push('reconciliation/', 'sync/')
    estimatedLinesRemoved += 200 // Reconciliation logic is typically 150-300 lines
    migrationSteps.push('Remove reconciliation logic - ExecutionOS handles state consistency')
  }

  if (analysis.retryLogic) {
    systemsReplaced.push('Retry System')
    functionsToDelete.push('retryOperation()', 'exponentialBackoff()', 'handleRetryFailure()')
    estimatedLinesRemoved += 150 // Retry logic is typically 100-200 lines
    migrationSteps.push('Remove retry logic - ExecutionOS guarantees delivery')
  }

  if (analysis.disputeHandling) {
    systemsReplaced.push('Dispute Handler')
    functionsToDelete.push('handleDispute()', 'escalateDispute()', 'resolveDispute()')
    estimatedLinesRemoved += 180 // Dispute handling is typically 150-250 lines
    migrationSteps.push('Remove dispute handling - ExecutionOS manages disputes')
  }

  if (analysis.eventualConsistencyHandlers) {
    systemsReplaced.push('Eventual Consistency Handler')
    functionsToDelete.push('handleEventualConsistency()', 'detectStaleness()', 'repairState()')
    estimatedLinesRemoved += 120 // Eventual consistency handlers are typically 100-150 lines
    migrationSteps.push('Remove eventual consistency handlers - ExecutionOS provides immediate consistency')
  }

  // Workflow-specific deletions
  switch (analysis.workflowType) {
    case 'invoice_payment':
      systemsReplaced.push('Invoice Payment Workflow')
      functionsToDelete.push('processInvoice()', 'verifyPayment()', 'updateInvoiceStatus()')
      modulesToDelete.push('invoices/', 'payments/')
      estimatedLinesRemoved += 300
      migrationSteps.push('Replace invoice payment workflow with OperationalState mirroring')
      confidence = 'high'
      break

    case 'subscription_management':
      systemsReplaced.push('Subscription Management System')
      functionsToDelete.push('renewSubscription()', 'cancelSubscription()', 'handleBillingCycle()')
      modulesToDelete.push('subscriptions/', 'billing/')
      estimatedLinesRemoved += 400
      migrationSteps.push('Replace subscription management with OperationalState mirroring')
      confidence = 'high'
      break

    case 'access_control':
      systemsReplaced.push('Access Control System')
      functionsToDelete.push('grantAccess()', 'revokeAccess()', 'checkPermissions()')
      modulesToDelete.push('permissions/', 'access/')
      estimatedLinesRemoved += 250
      migrationSteps.push('Replace access control with OperationalState mirroring')
      confidence = 'high'
      break

    case 'ticket_management':
      systemsReplaced.push('Ticket Management System')
      functionsToDelete.push('closeTicket()', 'updateTicketStatus()', 'assignTicket()')
      modulesToDelete.push('tickets/', 'support/')
      estimatedLinesRemoved += 350
      migrationSteps.push('Replace ticket management with OperationalState mirroring')
      confidence = 'medium'
      break

    case 'contract_lifecycle':
      systemsReplaced.push('Contract Lifecycle Management')
      functionsToDelete.push('terminateContract()', 'renewContract()', 'validateContract()')
      modulesToDelete.push('contracts/', 'legal/')
      estimatedLinesRemoved += 500
      migrationSteps.push('Replace contract lifecycle with OperationalState mirroring')
      confidence = 'medium'
      break

    default:
      systemsReplaced.push(`${analysis.workflowType} Workflow`)
      functionsToDelete.push(`process${analysis.workflowType}()`, `handle${analysis.workflowType}()`)
      estimatedLinesRemoved += 200
      migrationSteps.push(`Replace ${analysis.workflowType} workflow with OperationalState mirroring`)
      confidence = 'low'
  }

  // Add standard migration steps
  migrationSteps.unshift('Subscribe to ExecutionOS state stream')
  migrationSteps.push('Implement applyOperationalState() function')
  migrationSteps.push('Remove all workflow execution logic')
  migrationSteps.push('Remove all decision-making logic')
  migrationSteps.push('Test with state replay')

  // Calculate confidence based on analysis completeness
  if (analysis.pollingJobs > 0 && analysis.reconciliationLogic && analysis.retryLogic) {
    confidence = 'high'
  } else if (analysis.pollingJobs > 0 || analysis.reconciliationLogic) {
    confidence = 'medium'
  }

  return {
    estimatedLinesRemoved,
    systemsReplaced: [...new Set(systemsReplaced)], // Deduplicate
    cronJobsRemovable,
    functionsToDelete: [...new Set(functionsToDelete)],
    modulesToDelete: [...new Set(modulesToDelete)],
    migrationSteps,
    confidence,
  }
}

/**
 * Generate deletion report for multiple workflows.
 */
export function generateDeletionReport(
  analyses: WorkflowAnalysis[]
): {
  totalLinesRemoved: number
  totalCronJobsRemovable: number
  allSystemsReplaced: string[]
  allFunctionsToDelete: string[]
  allModulesToDelete: string[]
  migrationPlan: string[]
} {
  const recommendations = analyses.map(analyzeWorkflowForDeletion)
  
  const totalLinesRemoved = recommendations.reduce(
    (sum, r) => sum + r.estimatedLinesRemoved,
    0
  )
  
  const totalCronJobsRemovable = recommendations.reduce(
    (sum, r) => sum + r.cronJobsRemovable,
    0
  )
  
  const allSystemsReplaced = [...new Set(
    recommendations.flatMap(r => r.systemsReplaced)
  )]
  
  const allFunctionsToDelete = [...new Set(
    recommendations.flatMap(r => r.functionsToDelete)
  )]
  
  const allModulesToDelete = [...new Set(
    recommendations.flatMap(r => r.modulesToDelete)
  )]
  
  const migrationPlan = [
    '1. Subscribe to ExecutionOS state stream',
    '2. Implement applyOperationalState() for each workflow',
    '3. Remove workflow engines (see recommendations below)',
    '4. Remove polling jobs',
    '5. Remove reconciliation logic',
    '6. Remove retry logic',
    '7. Remove dispute handling',
    '8. Remove eventual consistency handlers',
    '9. Test with state replay',
    '10. Deploy passive mirror mode',
  ]
  
  return {
    totalLinesRemoved,
    totalCronJobsRemovable,
    allSystemsReplaced,
    allFunctionsToDelete,
    allModulesToDelete,
    migrationPlan,
  }
}
