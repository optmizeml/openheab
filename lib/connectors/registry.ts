/**
 * Connector Registry
 * 
 * Central registry for all connectors
 */

import { Connector } from './types'
import { OAuthConnector } from './oauth-connector'
import { ApiKeyConnector } from './api-key-connector'
import { BrowserConnector } from './browser-connector'
import { Microsoft365Connector } from './native/microsoft-365'
import { GitHubConnector } from './native/github'
import { ShopifyConnector } from './native/shopify'
import { ZoomConnector } from './native/zoom'
import { StripeConnector } from './native/stripe'
import { SalesforceConnector } from './native/salesforce'
import { PipedriveConnector } from './native/pipedrive'
import { TrelloConnector } from './native/trello'
import { AsanaConnector } from './native/asana'
import { JiraConnector } from './native/jira'
import { DropboxConnector } from './native/dropbox'

class ConnectorRegistry {
  private connectors: Map<string, Connector> = new Map()
  private browserConnector: BrowserConnector

  constructor() {
    // Initialize browser connector (always available as fallback)
    this.browserConnector = new BrowserConnector()
    this.register(this.browserConnector)

    // Register OAuth connectors
    this.registerOAuthConnectors()
    
    // Register API key connectors
    this.registerApiKeyConnectors()

    // Register native connectors
    this.registerNativeConnectors()
  }

  private registerOAuthConnectors() {
    // Google
    this.register(new OAuthConnector(
      'google',
      'Google',
      'Gmail, Calendar, Drive, Docs, Sheets',
      {
        provider: 'google',
        scopes: ['gmail', 'calendar', 'drive'],
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirectUri: process.env.GOOGLE_REDIRECT_URI || '',
      }
    ))

    // Slack
    this.register(new OAuthConnector(
      'slack',
      'Slack',
      'Send messages, create channels',
      {
        provider: 'slack',
        scopes: ['chat:write', 'channels:write'],
        clientId: process.env.SLACK_CLIENT_ID || '',
        clientSecret: process.env.SLACK_CLIENT_SECRET || '',
        redirectUri: process.env.SLACK_REDIRECT_URI || '',
      }
    ))

    // Notion
    this.register(new OAuthConnector(
      'notion',
      'Notion',
      'Create pages, update databases',
      {
        provider: 'notion',
        scopes: ['read', 'write'],
        clientId: process.env.NOTION_CLIENT_ID || '',
        clientSecret: process.env.NOTION_CLIENT_SECRET || '',
        redirectUri: process.env.NOTION_REDIRECT_URI || '',
      }
    ))
  }

  private registerApiKeyConnectors() {
    // HubSpot
    this.register(new ApiKeyConnector(
      'hubspot',
      'HubSpot',
      'CRM operations',
      {
        provider: 'hubspot',
        baseUrl: 'https://api.hubapi.com',
        apiKeyField: 'hapikey',
      }
    ))

    // Pipedrive - Now using native connector (removed from API key connectors)

    // Salesforce - Now using native OAuth connector (removed from API key connectors)

    // Jira - Now using native OAuth connector (removed from API key connectors)

    // Asana - Now using native OAuth connector (removed from API key connectors)
  }

  private registerNativeConnectors() {
    // Microsoft 365
    this.register(new Microsoft365Connector())

    // GitHub
    this.register(new GitHubConnector())

    // Shopify
    this.register(new ShopifyConnector())

    // Zoom
    this.register(new ZoomConnector())

    // Stripe
    this.register(new StripeConnector())

    // Salesforce
    this.register(new SalesforceConnector())

    // Pipedrive
    this.register(new PipedriveConnector())

    // Trello
    this.register(new TrelloConnector())

    // Asana
    this.register(new AsanaConnector())

    // Jira
    this.register(new JiraConnector())

    // Dropbox
    this.register(new DropboxConnector())
  }

  register(connector: Connector) {
    this.connectors.set(connector.id, connector)
  }

  get(id: string): Connector | undefined {
    return this.connectors.get(id)
  }

  getAll(): Connector[] {
    return Array.from(this.connectors.values())
  }

  getBrowserConnector(): BrowserConnector {
    return this.browserConnector
  }

  /**
   * Find connector for a given action
   * Returns native connector if available, else browser connector as fallback
   */
  async findConnectorForAction(
    action: string,
    userId: string
  ): Promise<{ connector: Connector; isFallback: boolean }> {
    // Check if any registered connector supports this action
    for (const connector of this.connectors.values()) {
      if (connector.id === 'browser') continue // Skip browser, use as fallback

      const capabilities = connector.listCapabilities()
      const supportsAction = capabilities.some(cap => cap.id === action)

      if (supportsAction) {
        // Check if connector is connected
        const health = await connector.healthCheck(userId)
        if (health.healthy) {
          return { connector, isFallback: false }
        }
      }
    }

    // Fallback to browser connector
    return { connector: this.browserConnector, isFallback: true }
  }
}

// Singleton instance
export const connectorRegistry = new ConnectorRegistry()
