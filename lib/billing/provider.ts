/**
 * PHASE 2: Billing Provider Adapter
 * 
 * Interface for billing providers (Stripe, etc.)
 * System works with adapter pattern for future providers
 */

export interface CheckoutSession {
  id: string
  url: string
}

export interface SubscriptionStatus {
  id: string
  status: 'active' | 'past_due' | 'cancelled' | 'trialing'
  planId: string
  currentPeriodEnd: string
  providerSubscriptionId?: string
  providerCustomerId?: string
}

export interface WebhookEvent {
  type: string
  data: Record<string, unknown>
}

export interface BillingProvider {
  /**
   * Create a checkout session for a user and plan
   */
  createCheckoutSession(
    userId: string,
    planId: string,
    successUrl: string,
    cancelUrl: string
  ): Promise<CheckoutSession>

  /**
   * Get subscription status for a user
   */
  getSubscriptionStatus(userId: string): Promise<SubscriptionStatus | null>

  /**
   * Handle webhook event from provider
   */
  handleWebhook(event: WebhookEvent): Promise<void>
}
