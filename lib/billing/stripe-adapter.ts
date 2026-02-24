/**
 * PHASE 2: Stripe Adapter Implementation
 * 
 * Implements BillingProvider interface for Stripe
 */

import Stripe from 'stripe'
import { createClient } from '@/lib/supabase/server'
import { BillingProvider, CheckoutSession, SubscriptionStatus, WebhookEvent } from './provider'
import { activatePlanEntitlements } from './entitlements'

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2024-11-20.acacia' as '2023-10-16',
})

export class StripeAdapter implements BillingProvider {
  async createCheckoutSession(
    userId: string,
    planId: string,
    successUrl: string,
    cancelUrl: string
  ): Promise<CheckoutSession> {
    const supabase = await createClient()
    
    // Get user email
    const { data: user } = await supabase.auth.admin.getUserById(userId)
    const email = user?.user?.email || ''
    
    // Get or create Stripe customer
    let customerId: string
    const { data: existingSub } = await supabase
      .from('subscriptions')
      .select('provider_customer_id')
      .eq('user_id', userId)
      .single()
    
    if (existingSub?.provider_customer_id) {
      customerId = existingSub.provider_customer_id
    } else {
      const customer = await stripe.customers.create({
        email,
        metadata: { userId },
      })
      customerId = customer.id
    }
    
    // Map planId to Stripe price ID (from env vars)
    const priceIdMap: Record<string, string> = {
      'pro': process.env.STRIPE_PRICE_ID_PRO || '',
      'elite': process.env.STRIPE_PRICE_ID_ELITE || '',
    }
    
    const priceId = priceIdMap[planId]
    if (!priceId) {
      throw new Error(`No Stripe price ID configured for plan: ${planId}`)
    }
    
    // Create checkout session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
        userId,
        planId,
      },
    })
    
    return {
      id: session.id,
      url: session.url || '',
    }
  }

  async getSubscriptionStatus(userId: string): Promise<SubscriptionStatus | null> {
    const supabase = await createClient()
    
    const { data: subscription } = await supabase
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .single()
    
    if (!subscription) {
      return null
    }
    
    return {
      id: subscription.id,
      status: subscription.status as SubscriptionStatus['status'],
      planId: subscription.plan_id,
      currentPeriodEnd: subscription.current_period_end,
      providerSubscriptionId: subscription.provider_subscription_id || undefined,
      providerCustomerId: subscription.provider_customer_id || undefined,
    }
  }

  async handleWebhook(event: WebhookEvent): Promise<void> {
    const supabase = await createClient()
    
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        const userId = session.metadata?.userId as string
        const planId = session.metadata?.planId as string
        
        if (!userId || !planId) {
          console.warn('Missing userId or planId in checkout session')
          return
        }
        
        // Get subscription from Stripe
        const subscriptionId = session.subscription as string
        if (!subscriptionId) {
          console.warn('No subscription ID in checkout session')
          return
        }
        
        const subscription = await stripe.subscriptions.retrieve(subscriptionId)
        
        // Create or update subscription record
        await supabase
          .from('subscriptions')
          .upsert({
            user_id: userId,
            status: subscription.status === 'active' ? 'active' : 'trialing',
            plan_id: planId,
            current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
            provider_subscription_id: subscription.id,
            provider_customer_id: subscription.customer as string,
            updated_at: new Date().toISOString(),
          })
        
        // Activate entitlements
        await activatePlanEntitlements(userId, planId)
        
        // Resume paused responsibilities
        await resumePausedResponsibilities(userId)
        
        break
      }
      
      case 'invoice.paid': {
        const invoice = event.data.object as Stripe.Invoice
        const subscriptionId = invoice.subscription as string
        
        if (!subscriptionId) return
        
        // Update subscription status to active
        await supabase
          .from('subscriptions')
          .update({
            status: 'active',
            current_period_end: invoice.period_end 
              ? new Date(invoice.period_end * 1000).toISOString()
              : null,
            updated_at: new Date().toISOString(),
          })
          .eq('provider_subscription_id', subscriptionId)
        
        break
      }
      
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const subscriptionId = invoice.subscription as string
        
        if (!subscriptionId) return
        
        // Get subscription
        const { data: subscription } = await supabase
          .from('subscriptions')
          .select('user_id')
          .eq('provider_subscription_id', subscriptionId)
          .single()
        
        if (!subscription) return
        
        // Set to past_due and start grace period (48 hours)
        const gracePeriodEnds = new Date()
        gracePeriodEnds.setHours(gracePeriodEnds.getHours() + 48)
        
        await supabase
          .from('subscriptions')
          .update({
            status: 'past_due',
            grace_period_ends_at: gracePeriodEnds.toISOString(),
            updated_at: new Date().toISOString(),
          })
          .eq('provider_subscription_id', subscriptionId)
        
        break
      }
      
      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        
        // Update subscription status to cancelled
        await supabase
          .from('subscriptions')
          .update({
            status: 'cancelled',
            updated_at: new Date().toISOString(),
          })
          .eq('provider_subscription_id', subscription.id)
        
        // PHASE 6: Do NOT delete responsibilities, just pause them
        const { data: subData } = await supabase
          .from('subscriptions')
          .select('user_id')
          .eq('provider_subscription_id', subscription.id)
          .single()
        
        if (subData) {
          await pauseResponsibilities(subData.user_id)
        }
        
        break
      }
    }
  }
}

/**
 * Resume paused responsibilities after payment
 */
async function resumePausedResponsibilities(userId: string): Promise<void> {
  const supabase = await createClient()
  
  // Resume responsibilities that were paused due to limits
  await supabase
    .from('responsibilities')
    .update({
      state: 'stable',
      paused_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .eq('state', 'paused')
}

/**
 * PHASE 6: Pause responsibilities without deleting them
 */
async function pauseResponsibilities(userId: string): Promise<void> {
  const supabase = await createClient()
  
  await supabase
    .from('responsibilities')
    .update({
      state: 'paused',
      paused_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId)
    .in('state', ['stable', 'scaling', 'under_converting'])
}
