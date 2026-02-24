/**
 * Shopify Connector
 * 
 * Native connector for Shopify operations:
 * - Products
 * - Orders
 * - Customers
 * - Inventory
 */

import { OAuthConnector } from '../oauth-connector'
import { ConnectorCapability, ConnectorProof } from '../types'
import { createClient } from '@/lib/supabase/server'

export class ShopifyConnector extends OAuthConnector {
  constructor() {
    super(
      'shopify',
      'Shopify',
      'Products, Orders, Customers, Inventory',
      {
        provider: 'shopify',
        scopes: ['read_products', 'write_products', 'read_orders', 'write_orders', 'read_customers', 'write_customers'],
        clientId: process.env.SHOPIFY_CLIENT_ID || '',
        clientSecret: process.env.SHOPIFY_CLIENT_SECRET || '',
        redirectUri: process.env.SHOPIFY_REDIRECT_URI || '',
      }
    )
  }

  protected getProviderCapabilities(): ConnectorCapability[] {
    return this.getCapabilities()
  }

  private getCapabilities(): ConnectorCapability[] {
    return [
      // Product capabilities
      {
        id: 'create_product',
        name: 'Create Product',
        description: 'Create a new product',
        inputSchema: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Product title' },
            bodyHtml: { type: 'string', description: 'Product description (HTML)' },
            vendor: { type: 'string', description: 'Product vendor' },
            productType: { type: 'string', description: 'Product type' },
            variants: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  price: { type: 'string', description: 'Variant price' },
                  sku: { type: 'string', description: 'Variant SKU' },
                  inventoryQuantity: { type: 'number', description: 'Inventory quantity' },
                },
              },
            },
            images: { type: 'array', items: { type: 'string' }, description: 'Product image URLs' },
            tags: { type: 'string', description: 'Comma-separated tags' },
          },
          required: ['title'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            adminGraphqlApiId: { type: 'string' },
            handle: { type: 'string' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'list_products',
        name: 'List Products',
        description: 'List products',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 50, maximum: 250, description: 'Number of results' },
            sinceId: { type: 'number', description: 'Return products after this ID' },
            vendor: { type: 'string', description: 'Filter by vendor' },
            productType: { type: 'string', description: 'Filter by product type' },
            collectionId: { type: 'number', description: 'Filter by collection ID' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            products: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      {
        id: 'update_product',
        name: 'Update Product',
        description: 'Update an existing product',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number', description: 'Product ID' },
            title: { type: 'string', description: 'Product title' },
            bodyHtml: { type: 'string', description: 'Product description (HTML)' },
            vendor: { type: 'string', description: 'Product vendor' },
            productType: { type: 'string', description: 'Product type' },
            tags: { type: 'string', description: 'Comma-separated tags' },
          },
          required: ['id'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            adminGraphqlApiId: { type: 'string' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      // Order capabilities
      {
        id: 'create_order',
        name: 'Create Order',
        description: 'Create a new order',
        inputSchema: {
          type: 'object',
          properties: {
            lineItems: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  variantId: { type: 'number', description: 'Product variant ID' },
                  quantity: { type: 'number', description: 'Quantity' },
                },
                required: ['variantId', 'quantity'],
              },
              description: 'Order line items',
            },
            email: { type: 'string', format: 'email', description: 'Customer email' },
            shippingAddress: {
              type: 'object',
              properties: {
                firstName: { type: 'string' },
                lastName: { type: 'string' },
                address1: { type: 'string' },
                city: { type: 'string' },
                province: { type: 'string' },
                country: { type: 'string' },
                zip: { type: 'string' },
              },
            },
            financialStatus: {
              type: 'string',
              enum: ['pending', 'authorized', 'partially_paid', 'paid', 'refunded', 'voided'],
              default: 'pending',
            },
          },
          required: ['lineItems'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            orderNumber: { type: 'number' },
            name: { type: 'string' },
            adminGraphqlApiId: { type: 'string' },
          },
        },
        riskLevel: 'high',
        requiresApproval: true,
      },
      {
        id: 'list_orders',
        name: 'List Orders',
        description: 'List orders',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 50, maximum: 250, description: 'Number of results' },
            sinceId: { type: 'number', description: 'Return orders after this ID' },
            status: {
              type: 'string',
              enum: ['open', 'closed', 'cancelled', 'any'],
              default: 'any',
            },
            financialStatus: { type: 'string', description: 'Filter by financial status' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            orders: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
      // Customer capabilities
      {
        id: 'create_customer',
        name: 'Create Customer',
        description: 'Create a new customer',
        inputSchema: {
          type: 'object',
          properties: {
            email: { type: 'string', format: 'email', description: 'Customer email' },
            firstName: { type: 'string', description: 'First name' },
            lastName: { type: 'string', description: 'Last name' },
            phone: { type: 'string', description: 'Phone number' },
            addresses: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  address1: { type: 'string' },
                  city: { type: 'string' },
                  province: { type: 'string' },
                  country: { type: 'string' },
                  zip: { type: 'string' },
                },
              },
            },
            tags: { type: 'string', description: 'Comma-separated tags' },
          },
          required: ['email'],
        },
        outputSchema: {
          type: 'object',
          properties: {
            id: { type: 'number' },
            adminGraphqlApiId: { type: 'string' },
          },
        },
        riskLevel: 'medium',
        requiresApproval: false,
      },
      {
        id: 'list_customers',
        name: 'List Customers',
        description: 'List customers',
        inputSchema: {
          type: 'object',
          properties: {
            limit: { type: 'number', default: 50, maximum: 250, description: 'Number of results' },
            sinceId: { type: 'number', description: 'Return customers after this ID' },
            email: { type: 'string', format: 'email', description: 'Filter by email' },
          },
        },
        outputSchema: {
          type: 'object',
          properties: {
            customers: { type: 'array', items: { type: 'object' } },
          },
        },
        riskLevel: 'low',
        requiresApproval: false,
      },
    ]
  }

  protected async executeProviderAction(userId: string, action: string, payload: any): Promise<any> {
    const { accessToken, shopDomain } = await this.getAccessTokenAndShop(userId)
    if (!accessToken || !shopDomain) {
      throw new Error('Shopify not connected. Please connect in account settings.')
    }

    const apiUrl = `https://${shopDomain}/admin/api/2024-01`

    switch (action) {
      case 'create_product':
        return this.createProduct(apiUrl, accessToken, payload)
      case 'list_products':
        return this.listProducts(apiUrl, accessToken, payload)
      case 'update_product':
        return this.updateProduct(apiUrl, accessToken, payload)
      case 'create_order':
        return this.createOrder(apiUrl, accessToken, payload)
      case 'list_orders':
        return this.listOrders(apiUrl, accessToken, payload)
      case 'create_customer':
        return this.createCustomer(apiUrl, accessToken, payload)
      case 'list_customers':
        return this.listCustomers(apiUrl, accessToken, payload)
      default:
        throw new Error(`Action ${action} not implemented for Shopify`)
    }
  }

  private async getAccessTokenAndShop(userId: string): Promise<{ accessToken: string | null; shopDomain: string | null }> {
    const supabase = await createClient()
    const { data } = await supabase
      .from('oauth_connections')
      .select('*')
      .eq('user_id', userId)
      .eq('provider', 'shopify')
      .single()

    if (!data || !data.access_token) {
      return { accessToken: null, shopDomain: null }
    }

    // Extract shop domain from metadata or use stored value
    const shopDomain = data.metadata?.shop_domain || data.metadata?.shop || null

    return { accessToken: data.access_token, shopDomain }
  }

  private async createProduct(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/products.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product: {
          title: payload.title,
          body_html: payload.bodyHtml,
          vendor: payload.vendor,
          product_type: payload.productType,
          variants: payload.variants?.map((v: any) => ({
            price: v.price,
            sku: v.sku,
            inventory_quantity: v.inventoryQuantity,
          })),
          images: payload.images?.map((url: string) => ({ src: url })),
          tags: payload.tags,
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create product: ${error.errors || response.statusText}`)
    }

    const result = await response.json()
    const product = result.product
    return {
      id: product.id,
      adminGraphqlApiId: product.admin_graphql_api_id,
      handle: product.handle,
    }
  }

  private async listProducts(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const limit = Math.min(payload.limit || 50, 250)
    const params = new URLSearchParams({ limit: limit.toString() })
    if (payload.sinceId) params.append('since_id', payload.sinceId.toString())
    if (payload.vendor) params.append('vendor', payload.vendor)
    if (payload.productType) params.append('product_type', payload.productType)
    if (payload.collectionId) params.append('collection_id', payload.collectionId.toString())

    const response = await fetch(`${apiUrl}/products.json?${params}`, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list products: ${response.statusText}`)
    }

    const result = await response.json()
    return { products: result.products }
  }

  private async updateProduct(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/products/${payload.id}.json`, {
      method: 'PUT',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product: {
          id: payload.id,
          title: payload.title,
          body_html: payload.bodyHtml,
          vendor: payload.vendor,
          product_type: payload.productType,
          tags: payload.tags,
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to update product: ${error.errors || response.statusText}`)
    }

    const result = await response.json()
    const product = result.product
    return {
      id: product.id,
      adminGraphqlApiId: product.admin_graphql_api_id,
    }
  }

  private async createOrder(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/orders.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        order: {
          line_items: payload.lineItems.map((item: any) => ({
            variant_id: item.variantId,
            quantity: item.quantity,
          })),
          email: payload.email,
          shipping_address: payload.shippingAddress,
          financial_status: payload.financialStatus || 'pending',
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create order: ${error.errors || response.statusText}`)
    }

    const result = await response.json()
    const order = result.order
    return {
      id: order.id,
      orderNumber: order.order_number,
      name: order.name,
      adminGraphqlApiId: order.admin_graphql_api_id,
    }
  }

  private async listOrders(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const limit = Math.min(payload.limit || 50, 250)
    const params = new URLSearchParams({ limit: limit.toString() })
    if (payload.sinceId) params.append('since_id', payload.sinceId.toString())
    if (payload.status && payload.status !== 'any') params.append('status', payload.status)
    if (payload.financialStatus) params.append('financial_status', payload.financialStatus)

    const response = await fetch(`${apiUrl}/orders.json?${params}`, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list orders: ${response.statusText}`)
    }

    const result = await response.json()
    return { orders: result.orders }
  }

  private async createCustomer(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const response = await fetch(`${apiUrl}/customers.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer: {
          email: payload.email,
          first_name: payload.firstName,
          last_name: payload.lastName,
          phone: payload.phone,
          addresses: payload.addresses,
          tags: payload.tags,
        },
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(`Failed to create customer: ${error.errors || response.statusText}`)
    }

    const result = await response.json()
    const customer = result.customer
    return {
      id: customer.id,
      adminGraphqlApiId: customer.admin_graphql_api_id,
    }
  }

  private async listCustomers(apiUrl: string, accessToken: string, payload: any): Promise<any> {
    const limit = Math.min(payload.limit || 50, 250)
    const params = new URLSearchParams({ limit: limit.toString() })
    if (payload.sinceId) params.append('since_id', payload.sinceId.toString())
    if (payload.email) params.append('email', payload.email)

    const response = await fetch(`${apiUrl}/customers.json?${params}`, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    })

    if (!response.ok) {
      throw new Error(`Failed to list customers: ${response.statusText}`)
    }

    const result = await response.json()
    return { customers: result.customers }
  }

  async runAction(
    userId: string,
    action: string,
    payload: any,
    options?: { requireApproval?: boolean }
  ): Promise<{ success: boolean; result?: any; proof?: ConnectorProof; error?: string }> {
    try {
      const result = await this.executeProviderAction(userId, action, payload)
      const proof = this.generateProof(
        `shopify_${action}_${Date.now()}`,
        action,
        payload,
        result,
        result.id?.toString(),
        result.adminGraphqlApiId ? `https://admin.shopify.com/store/${result.id}` : undefined
      )

      return { success: true, result, proof }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  }
}
