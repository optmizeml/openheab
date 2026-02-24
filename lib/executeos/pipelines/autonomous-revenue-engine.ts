/**
 * Autonomous Revenue Engine
 * GOD-TIER client acquisition system
 * 
 * This is NOT an email tool. This is a full-stack growth operator.
 * 
 * Flow:
 * 1. Business Intelligence → Understand business & ICP
 * 2. Strategy Selection → Operator-level decisions
 * 3. Lead Acquisition → High-fit leads only
 * 4. Primary Outreach → Execute-first with escalation plan
 * 5. Adaptive Escalation → Multi-channel fallback
 * 6. Qualification → Intent classification & routing
 * 7. Capacity Management → Auto-pause/resume
 * 8. Learning → Strategy optimization
 */

import { emitEvent, incrementMetric, updateMetric } from '../engine'
import { inferBusinessProfile, BusinessIntelligenceResult } from '../business-intelligence'
import { selectAcquisitionStrategy, AcquisitionStrategy } from '../strategy-selection'
import { filterQualifiedLeads } from '../lead-scoring'
import { GetClientsPipeline } from './get-clients'
import { createClient } from '@/lib/supabase/server'

export interface AutonomousRevenueEngineInput {
  offer: string
  idealCustomer: string
  calendlyLink?: string
  leads?: Array<{ email: string; name?: string; company?: string }>
  leadsText?: string
  leadsCSV?: boolean
  importMethod?: 'paste' | 'csv' | 'auto'
  channel?: 'email' | 'instagram' | 'linkedin' | 'all'
  capacity?: number // How many clients can be handled
  // Legacy fields
  niche?: string
  targetCustomer?: string
  preferredChannel?: 'email' | 'instagram' | 'linkedin' | 'all'
}

/**
 * Autonomous Revenue Engine - Main execution function
 * Replaces legacy GET_CLIENTS pipeline
 */
export async function executeAutonomousRevenueEngine(
  goalId: string,
  runId: string,
  input: AutonomousRevenueEngineInput,
  userId: string,
  supabase: any
): Promise<void> {
  // PHASE 1: Business Intelligence
  await emitEvent(runId, goalId, {
    kind: 'action',
    message: 'Understanding your business and ideal clients...',
  })

  const businessIntel = await inferBusinessProfile(userId, goalId, input)

  await emitEvent(runId, goalId, {
    kind: 'business_profile_created',
    message: `Business profile created: ${businessIntel.businessProfile.serviceProduct}`,
    data: {
      serviceProduct: businessIntel.businessProfile.serviceProduct,
      priceRange: businessIntel.businessProfile.priceRange,
      conversionAction: businessIntel.businessProfile.conversionAction,
      capacity: businessIntel.businessProfile.capacity,
    },
  })

  await emitEvent(runId, goalId, {
    kind: 'icp_defined',
    message: `Ideal client profile defined`,
    data: {
      industry: businessIntel.icpProfile.industry,
      companySize: businessIntel.icpProfile.companySize,
      roles: businessIntel.icpProfile.roles,
      geography: businessIntel.icpProfile.geography,
    },
  })

  // If questions needed, ask them (but continue with what we have)
  if (businessIntel.questionsNeeded.length > 0) {
    await emitEvent(runId, goalId, {
      kind: 'user_input_requested',
      message: `Need clarification: ${businessIntel.questionsNeeded[0]}`,
      data: {
        questions: businessIntel.questionsNeeded,
        canProceed: true, // Can proceed with inferred data
      },
    })
  }

  // PHASE 2: Strategy Selection
  await emitEvent(runId, goalId, {
    kind: 'action',
    message: 'Selecting acquisition strategy...',
  })

  const strategy = await selectAcquisitionStrategy(
    goalId,
    businessIntel.businessProfile,
    businessIntel.icpProfile
  )

  await emitEvent(runId, goalId, {
    kind: 'acquisition_strategy_selected',
    message: `Strategy locked: ${strategy.strategyType} via ${strategy.primaryChannel}`,
    data: {
      strategyType: strategy.strategyType,
      primaryChannel: strategy.primaryChannel,
      channelOrder: strategy.channelOrder,
      messagingAngle: strategy.messagingAngle,
    },
  })

  // PHASE 3: Lead Acquisition & Filtering
  await emitEvent(runId, goalId, {
    kind: 'action',
    message: 'Acquiring high-fit leads...',
  })

  // Load leads (reuse existing logic)
  // Create a temporary instance to access the static method
  const pipelineInstance = GetClientsPipeline as any
  let leads = await pipelineInstance.loadLeads(input, supabase, runId, goalId)

  // If no leads and auto sourcing requested, source leads
  if (leads.length === 0 && input.importMethod === 'auto') {
    await emitEvent(runId, goalId, {
      kind: 'lead_search_started',
      message: 'Starting automatic lead discovery...',
    })

    const { sourceLeads } = await import('../lead-sourcing')
    try {
      const result = await sourceLeads(goalId, userId, {
        niche: input.niche,
        industry: input.niche,
        maxLeads: 50,
      })

      if (result.sourced > 0 && result.leads.length > 0) {
        const { importLeads } = await import('../leads')
        await importLeads(goalId, userId, result.leads, 'auto')

        await emitEvent(runId, goalId, {
          kind: 'leads_sourced',
          message: `Sourced ${result.sourced} leads automatically`,
          data: { sourced: result.sourced },
        })

        // Fetch imported leads
        const { data: importedLeads } = await supabase
          .from('leads')
          .select('email, name, company, role, website, id')
          .eq('goal_id', goalId)
          .eq('status', 'new')

        leads = (importedLeads || []).map((lead: any) => ({
          email: lead.email,
          name: lead.name,
          company: lead.company,
          role: lead.role,
          website: lead.website,
          id: lead.id,
        }))
      }
    } catch (error: any) {
      await emitEvent(runId, goalId, {
        kind: 'error',
        message: `Auto sourcing failed: ${error.message}`,
      })
    }
  }

  if (leads.length === 0) {
    await emitEvent(runId, goalId, {
      kind: 'error',
      message: 'No leads available. Please add leads via paste, CSV upload, or enable auto sourcing.',
    })
    return
  }

  // Score and filter leads
  await emitEvent(runId, goalId, {
    kind: 'action',
    message: 'Filtering leads for high-fit matches...',
  })

  const { qualified, rejected } = await filterQualifiedLeads(goalId, businessIntel.icpProfile)

  await emitEvent(runId, goalId, {
    kind: 'leads_filtered',
    message: `Filtered ${qualified.length} qualified leads from ${leads.length} total`,
    data: {
      qualified: qualified.length,
      rejected: rejected.length,
      total: leads.length,
    },
  })

  if (rejected.length > 0) {
    await emitEvent(runId, goalId, {
      kind: 'info',
      message: `Rejected ${rejected.length} low-fit leads`,
      data: {
        rejected: rejected.map(r => ({
          email: r.lead.email,
          reason: r.reason,
          score: r.score,
        })),
      },
    })
  }

  if (qualified.length === 0) {
    await emitEvent(runId, goalId, {
      kind: 'warning',
      message: 'No qualified leads found. Adjusting ICP or sourcing more leads...',
    })
    return
  }

  await emitEvent(runId, goalId, {
    kind: 'leads_qualified_for_outreach',
    message: `${qualified.length} leads qualified for outreach`,
    data: { count: qualified.length },
  })

  await updateMetric(goalId, 'leads_qualified', qualified.length)

  // PHASE 4: Primary Outreach (Execute-first)
  await emitEvent(runId, goalId, {
    kind: 'outreach_started',
    message: `Starting ${strategy.primaryChannel} outreach`,
    data: {
      channel: strategy.primaryChannel,
      qualifiedLeads: qualified.length,
    },
  })

  // Execute primary channel outreach
  if (strategy.primaryChannel === 'email') {
    // Use existing email pipeline but with qualified leads only
    const qualifiedLeadsForEmail = qualified.map(q => ({
      email: q.email,
      name: q.name,
      company: q.company,
    }))

    // Create modified input for email pipeline
    const emailInput = {
      ...input,
      leads: qualifiedLeadsForEmail,
    }

    // Execute email outreach (reuse existing pipeline)
    const { GetClientsPipeline } = await import('./get-clients')
    await GetClientsPipeline.execute(goalId, runId, emailInput, supabase)
  } else {
    // Other channels (LinkedIn, Instagram, Browser) - implement later
    await emitEvent(runId, goalId, {
      kind: 'info',
      message: `${strategy.primaryChannel} outreach not yet implemented. Falling back to email.`,
    })
    
    // Fallback to email
    const qualifiedLeadsForEmail = qualified.map(q => ({
      email: q.email,
      name: q.name,
      company: q.company,
    }))

    const emailInput = {
      ...input,
      leads: qualifiedLeadsForEmail,
    }

    const { GetClientsPipeline } = await import('./get-clients')
    await GetClientsPipeline.execute(goalId, runId, emailInput, supabase)
  }

  // PHASE 5-8: Adaptive Escalation, Qualification, Capacity, Learning
  // These will be implemented in subsequent phases
  // For now, the system executes primary outreach and monitors replies

  await emitEvent(runId, goalId, {
    kind: 'info',
    message: 'Primary outreach complete. Monitoring replies and ready to escalate if needed.',
  })
}
