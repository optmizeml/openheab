/**
 * Stripe Connector
 * 
 * Native connector for Stripe payment operations:
 * - Payment intents
 * - Payments
 * - Refunds
 * - Customers
 * - Subscriptions (for user's customers)
 */

import { ApiKeyConnector } from '../api-key-connector'
import { ConnectorCapability, ConnectorProof } from '../types'
import { createClient } from '@/lib/supabase/server'
import Stripe from 'stripe'

export class StripeConnector extends ApiKeyConnector {
  constructor() {
    super(
      'stripe',
      'Stripe',
      'Payment processing and customer management',
      {
        provider: 'stripe',
        baseUrl: 'https://api.stripe.com/v1',
        apiKeyField: 'Authorization',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return [
      // Payment capabilities
      {
        id: 'create_payment_intent',
        name: 'Create Payment Intent',
        description: 'Create a payment intent for processing a payment',
        inputSchema: {
          type: 'object',
          properties: {
            amount: { type: 'number', description: 'Amount in cents (e.g., 1000 = $10.00)' },
            currency: { type: 'string', default: 'usd', description: 'Currency code (e.g., usd, eur)' },
            customer_id: { type: 'string', description: 'Stripe customer ID (optional)' },
            payment_method_id: { type: 'string', description: 'Payment method ID (optional)' },
            description: { type: 'string', description: 'Payment description' },
            metadata: { type: 'object', description: 'Additional metadata' },
            confirm: { type: 'boolean', default: false, description: 'Confirm payment immediately' },
          },
          required: ['amount'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            client_secret: { type: 'string' },
            amount: { type: 'number' },
            currency: { type: 'string' },
            status: { type: 'string' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'list_payments',
        name: 'List Payments',
        description: 'List payment intents',
        inputSchema: {
          type: 'object',
          properties: {
            customer_id: { type: 'string', description: 'Filter by customer ID' },
            limit: { type: 'number', default: 10, description: 'Number of results' },
            starting_after: { type: 'string', description: 'Pagination cursor' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            data: { type: 'array', items: { type: 'object' } },
            has_more: { type: 'boolean' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'refund_payment',
        name: 'Refund Payment',
        description: 'Refund a payment intent or charge',
        inputSchema: {
          type: 'object',
          properties: {
            payment_intent_id: { type: 'string', description: 'Payment intent ID to refund' },
            amount: { type: 'number', description: 'Amount to refund in cents (optional, full refund if omitted)' },
            reason: { type: 'string', enum: ['duplicate', 'fraudulent', 'requested_by_customer'], description: 'Refund reason' },
            metadata: { type: 'object', description: 'Additional metadata' },
          },
          required: ['payment_intent_id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            amount: { type: 'number' },
            status: { type: 'string' },
            refunded: { type: 'boolean' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'create_customer',
        name: 'Create Customer',
        description: 'Create a Stripe customer',
        inputSchema: {
          type: 'object',
          properties: {
            email: { type: 'string', description: 'Customer email' },
            name: { type: 'string', description: 'Customer name' },
            phone: { type: 'string', description: 'Customer phone' },
            description: { type: 'string', description: 'Customer description' },
            metadata: { type: 'object', description: 'Additional metadata' },
          },
          required: ['email'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            email: { type: 'string' },
            name: { type: 'string' },
            created: { type: 'number' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'list_customers',
        name: 'List Customers',
        description: 'List Stripe customers',
        inputSchema: {
          type: 'object',
          properties: {
            email: { type: 'string', description: 'Filter by email' },
            limit: { type: 'number', default: 10, description: 'Number of results' },
            starting_after: { type: 'string', description: 'Pagination cursor' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            data: { type: 'array', items: { type: 'object' } },
            has_more: { type: 'boolean' },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'create_subscription',
        name: 'Create Subscription',
        description: 'Create a subscription for a customer',
        inputSchema: {
          type: 'object',
          properties: {
            customer_id: { type: 'string', description: 'Stripe customer ID' },
            price_id: { type: 'string', description: 'Stripe price ID' },
            payment_behavior: { type: 'string', enum: ['default_incomplete', 'error_if_incomplete', 'pending_if_incomplete'], description: 'Payment behavior' },
            metadata: { type: 'object', description: 'Additional metadata' },
          },
          required: ['customer_id', 'price_id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            customer: { type: 'string' },
            status: { type: 'string' },
            current_period_end: { type: 'number' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
    ]
  }

  // Override executeApiAction from ApiKeyConnector
  protected async executeApiAction(apiKey: string, action: string, payload: any): Promise<any> {
    // Create Stripe client with the API key
    const stripe = new Stripe(apiKey, {
      apiVersion: '2023-10-16',
      typescript: true,
    })

    switch (action) {
      case 'create_payment_intent':
        return this.createPaymentIntent(stripe, payload)
      case 'list_payments':
        return this.listPayments(stripe, payload)
      case 'refund_payment':
        return this.refundPayment(stripe, payload)
      case 'create_customer':
        return this.createCustomer(stripe, payload)
      case 'list_customers':
        return this.listCustomers(stripe, payload)
      case 'create_subscription':
        return this.createSubscription(stripe, payload)
      default:
        throw new Error(`Action ${action} not implemented for Stripe`)
    }
  }

  private async createPaymentIntent(stripe: Stripe, payload: any): Promise<any> {
    const params: Stripe.PaymentIntentCreateParams = {
      amount: payload.amount,
      currency: payload.currency || 'usd',
      description: payload.description,
      metadata: payload.metadata || {},
    }

    if (payload.customer_id) {
      params.customer = payload.customer_id
    }

    if (payload.payment_method_id) {
      params.payment_method = payload.payment_method_id
    }

    if (payload.confirm) {
      params.confirm = true
    }

    const paymentIntent = await stripe.paymentIntents.create(params)

    return {
      id: paymentIntent.id,
      client_secret: paymentIntent.client_secret,
      amount: paymentIntent.amount,
      currency: paymentIntent.currency,
      status: paymentIntent.status,
    }
  }

  private async listPayments(stripe: Stripe, payload: any): Promise<any> {
    const params: Stripe.PaymentIntentListParams = {
      limit: payload.limit || 10,
    }

    if (payload.customer_id) {
      params.customer = payload.customer_id
    }

    if (payload.starting_after) {
      params.starting_after = payload.starting_after
    }

    const paymentIntents = await stripe.paymentIntents.list(params)

    return {
      data: paymentIntents.data.map(pi => ({
        id: pi.id,
        amount: pi.amount,
        currency: pi.currency,
        status: pi.status,
        customer: pi.customer,
        created: pi.created,
      })),
      has_more: paymentIntents.has_more,
    }
  }

  private async refundPayment(stripe: Stripe, payload: any): Promise<any> {
    // First, get the payment intent to find the charge
    const paymentIntent = await stripe.paymentIntents.retrieve(payload.payment_intent_id)

    if (!paymentIntent.latest_charge || typeof paymentIntent.latest_charge !== 'string') {
      throw new Error('Payment intent has no charge to refund')
    }

    const params: Stripe.RefundCreateParams = {
      charge: paymentIntent.latest_charge,
      metadata: payload.metadata || {},
    }

    if (payload.amount) {
      params.amount = payload.amount
    }

    if (payload.reason) {
      params.reason = payload.reason
    }

    const refund = await stripe.refunds.create(params)

    return {
      id: refund.id,
      amount: refund.amount,
      status: refund.status,
      refunded: true,
    }
  }

  private async createCustomer(stripe: Stripe, payload: any): Promise<any> {
    const params: Stripe.CustomerCreateParams = {
      email: payload.email,
      metadata: payload.metadata || {},
    }

    if (payload.name) {
      params.name = payload.name
    }

    if (payload.phone) {
      params.phone = payload.phone
    }

    if (payload.description) {
      params.description = payload.description
    }

    const customer = await stripe.customers.create(params)

    return {
      id: customer.id,
      email: customer.email,
      name: customer.name,
      created: customer.created,
    }
  }

  private async listCustomers(stripe: Stripe, payload: any): Promise<any> {
    const params: Stripe.CustomerListParams = {
      limit: payload.limit || 10,
    }

    if (payload.email) {
      params.email = payload.email
    }

    if (payload.starting_after) {
      params.starting_after = payload.starting_after
    }

    const customers = await stripe.customers.list(params)

    return {
      data: customers.data.map(c => ({
        id: c.id,
        email: c.email,
        name: c.name,
        created: c.created,
      })),
      has_more: customers.has_more,
    }
  }

  private async createSubscription(stripe: Stripe, payload: any): Promise<any> {
    const params: Stripe.SubscriptionCreateParams = {
      customer: payload.customer_id,
      items: [{ price: payload.price_id }],
      metadata: payload.metadata || {},
    }

    if (payload.payment_behavior) {
      params.payment_behavior = payload.payment_behavior
    }

    const subscription = await stripe.subscriptions.create(params)

    return {
      id: subscription.id,
      customer: subscription.customer as string,
      status: subscription.status,
      current_period_end: subscription.current_period_end,
    }
  }

  // Override testApiKey from ApiKeyConnector for Stripe-specific health check
  protected async testApiKey(apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      const stripe = new Stripe(apiKey, {
        apiVersion: '2023-10-16',
        typescript: true,
      })
      // Test API key by making a simple request
      await stripe.customers.list({ limit: 1 })
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }

  // Override runAction to customize proof generation with Stripe dashboard links
  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    const health = await this.healthCheck(userId)
    if (!health.healthy) {
      return { success: false, error: health.error || 'Connector not connected' }
    }

    try {
      const supabase = await createClient()
      const { data } = await supabase
        .from('api_key_connections')
        .select('*')
        .eq('user_id', userId)
        .eq('provider', 'stripe')
        .single()

      if (!data) {
        return { success: false, error: 'API key not found' }
      }

      const result = await this.executeApiAction(data.api_key, action, payload)
      
      // Generate proof with Stripe dashboard link
      const dashboardPath = action === 'create_payment_intent' ? 'payments' 
        : action === 'create_customer' ? 'customers' 
        : action === 'create_subscription' ? 'subscriptions'
        : 'payments'
      const externalLink = `https://dashboard.stripe.com/${dashboardPath}/${result.id}`
      
      const proof = this.generateProof(
        `stripe_${action}_${Date.now()}`,
        action,
        payload,
        result,
        result.id,
        externalLink
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
