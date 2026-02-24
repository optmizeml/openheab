# PHASE 8 — NATIVE CONNECTORS

## Overview

Phase 8 implements **native connectors** for key services, providing full API integration with Microsoft 365 (Graph API), GitHub, and Shopify. These connectors demonstrate the connector framework's capabilities with real API implementations, proof generation, and health monitoring.

**Key Principle**: Native connectors provide faster, more reliable execution than browser fallback, with full API capabilities and proof bundles.

## Architecture

### Connector Types

1. **Microsoft 365 Connector** (`lib/connectors/native/microsoft-365.ts`)
   - Outlook (Email)
   - Calendar (Events)
   - OneDrive (Files)
   - Teams (Messages)

2. **GitHub Connector** (`lib/connectors/native/github.ts`)
   - Repository management
   - Issues
   - Pull Requests
   - Actions

3. **Shopify Connector** (`lib/connectors/native/shopify.ts`)
   - Products
   - Orders
   - Customers
   - Inventory

### Connector Structure

All native connectors extend `OAuthConnector` and implement:
- **Capability Definitions**: JSON schemas for inputs/outputs
- **API Integration**: Real API calls to service endpoints
- **Token Management**: OAuth token refresh and validation
- **Proof Generation**: Verifiable proof bundles for all actions
- **Error Handling**: Graceful error handling and reporting

## Microsoft 365 Connector

### Capabilities

#### Email
- **send_email**: Send email via Outlook
  - Input: `to`, `cc`, `subject`, `body`, `attachments`
  - Output: `id`, `messageId`, `webLink`
  - Risk: High (requires approval)
- **list_emails**: List emails from inbox
  - Input: `folder`, `filter`, `top`
  - Output: Array of emails
  - Risk: Low

#### Calendar
- **create_event**: Create calendar event
  - Input: `subject`, `start`, `end`, `location`, `attendees`, `body`
  - Output: `id`, `webLink`
  - Risk: Medium (requires approval)
- **list_events**: List calendar events
  - Input: `startDateTime`, `endDateTime`, `top`
  - Output: Array of events
  - Risk: Low

#### OneDrive
- **upload_file**: Upload file to OneDrive
  - Input: `fileName`, `fileContent` (base64), `folderPath`
  - Output: `id`, `webUrl`, `downloadUrl`
  - Risk: Medium
- **list_files**: List files in OneDrive
  - Input: `folderPath`, `filter`, `top`
  - Output: Array of files
  - Risk: Low

### API Integration

**Base URL**: `https://graph.microsoft.com/v1.0`

**Authentication**: OAuth 2.0 with token refresh

**Example**:
```typescript
const connector = connectorRegistry.get('microsoft365')
const result = await connector.runAction(userId, 'send_email', {
  to: ['recipient@example.com'],
  subject: 'Test Email',
  body: 'Test body',
})
```

## GitHub Connector

### Capabilities

#### Repository
- **create_repository**: Create new repository
  - Input: `name`, `description`, `private`, `autoInit`
  - Output: `id`, `fullName`, `htmlUrl`, `cloneUrl`
  - Risk: Medium (requires approval)
- **list_repositories**: List user repositories
  - Input: `type`, `sort`, `direction`, `perPage`
  - Output: Array of repositories
  - Risk: Low

#### Issues
- **create_issue**: Create new issue
  - Input: `owner`, `repo`, `title`, `body`, `labels`, `assignees`
  - Output: `id`, `number`, `htmlUrl`
  - Risk: Medium (requires approval)
- **list_issues**: List issues in repository
  - Input: `owner`, `repo`, `state`, `labels`, `perPage`
  - Output: Array of issues
  - Risk: Low

#### Pull Requests
- **create_pull_request**: Create new pull request
  - Input: `owner`, `repo`, `title`, `body`, `head`, `base`, `draft`
  - Output: `id`, `number`, `htmlUrl`
  - Risk: High (requires approval)
- **list_pull_requests**: List pull requests
  - Input: `owner`, `repo`, `state`, `perPage`
  - Output: Array of pull requests
  - Risk: Low

### API Integration

**Base URL**: `https://api.github.com`

**Authentication**: OAuth token (GitHub tokens don't expire)

**Example**:
```typescript
const connector = connectorRegistry.get('github')
const result = await connector.runAction(userId, 'create_issue', {
  owner: 'test-user',
  repo: 'test-repo',
  title: 'Bug Report',
  body: 'Description of bug',
})
```

## Shopify Connector

### Capabilities

#### Products
- **create_product**: Create new product
  - Input: `title`, `bodyHtml`, `vendor`, `productType`, `variants`, `images`, `tags`
  - Output: `id`, `adminGraphqlApiId`, `handle`
  - Risk: High (requires approval)
- **list_products**: List products
  - Input: `limit`, `sinceId`, `vendor`, `productType`, `collectionId`
  - Output: Array of products
  - Risk: Low
- **update_product**: Update existing product
  - Input: `id`, `title`, `bodyHtml`, `vendor`, `productType`, `tags`
  - Output: `id`, `adminGraphqlApiId`
  - Risk: High (requires approval)

#### Orders
- **create_order**: Create new order
  - Input: `lineItems`, `email`, `shippingAddress`, `financialStatus`
  - Output: `id`, `orderNumber`, `name`, `adminGraphqlApiId`
  - Risk: High (requires approval)
- **list_orders**: List orders
  - Input: `limit`, `sinceId`, `status`, `financialStatus`
  - Output: Array of orders
  - Risk: Low

#### Customers
- **create_customer**: Create new customer
  - Input: `email`, `firstName`, `lastName`, `phone`, `addresses`, `tags`
  - Output: `id`, `adminGraphqlApiId`
  - Risk: Medium
- **list_customers**: List customers
  - Input: `limit`, `sinceId`, `email`
  - Output: Array of customers
  - Risk: Low

### API Integration

**Base URL**: `https://{shop-domain}/admin/api/2024-01`

**Authentication**: OAuth token with shop domain

**Example**:
```typescript
const connector = connectorRegistry.get('shopify')
const result = await connector.runAction(userId, 'create_product', {
  title: 'Test Product',
  bodyHtml: '<p>Product description</p>',
  vendor: 'Test Vendor',
})
```

## Connector Registry Integration

### Registration

Native connectors are automatically registered in `lib/connectors/registry.ts`:

```typescript
private registerNativeConnectors() {
  this.register(new Microsoft365Connector())
  this.register(new GitHubConnector())
  this.register(new ShopifyConnector())
}
```

### Finding Connectors

The registry finds connectors for actions:

```typescript
const { connector, isFallback } = await connectorRegistry.findConnectorForAction('send_email', userId)
```

**Priority**:
1. Native connector with matching capability
2. Browser connector (fallback)

## Proof Generation

All native connectors generate proof bundles:

```typescript
{
  actionId: 'm365_send_email_1234567890',
  timestamp: '2024-01-01T00:00:00Z',
  action: 'send_email',
  payload: { ... },
  result: { ... },
  externalId: 'msg-123',
  externalLink: 'https://outlook.live.com/mail/0/msg-123',
}
```

**Proof Anchors**:
- External ID (message ID, issue number, order ID)
- External Link (web URL to resource)
- Timestamp
- Payload hash
- Result hash

## Error Handling

All connectors handle errors gracefully:

```typescript
try {
  const result = await connector.runAction(userId, action, payload)
  return { success: true, result, proof }
} catch (error: any) {
  return { success: false, error: error.message }
}
```

**Error Types**:
- Connection errors (not connected)
- Authentication errors (token expired/invalid)
- API errors (invalid request, rate limits)
- Validation errors (missing required fields)

## Health Checks

Connectors implement health checks:

```typescript
const health = await connector.healthCheck(userId)
if (!health.healthy) {
  // Handle unhealthy connector
}
```

**Health Check Steps**:
1. Verify OAuth connection exists
2. Check token validity
3. Refresh token if expired
4. Test API connection

## Testing

Comprehensive tests cover:
- ✅ Capability definitions
- ✅ API integration
- ✅ Proof generation
- ✅ Error handling
- ✅ Registry integration

Run tests:
```bash
npm test tests/native-connectors.test.ts
```

## Environment Variables

### Microsoft 365
- `MICROSOFT_CLIENT_ID`: Azure AD app client ID
- `MICROSOFT_CLIENT_SECRET`: Azure AD app client secret
- `MICROSOFT_REDIRECT_URI`: OAuth redirect URI

### GitHub
- `GITHUB_CLIENT_ID`: GitHub OAuth app client ID
- `GITHUB_CLIENT_SECRET`: GitHub OAuth app client secret
- `GITHUB_REDIRECT_URI`: OAuth redirect URI

### Shopify
- `SHOPIFY_CLIENT_ID`: Shopify app client ID
- `SHOPIFY_CLIENT_SECRET`: Shopify app client secret
- `SHOPIFY_REDIRECT_URI`: OAuth redirect URI

## Future Enhancements

- **More Connectors**: Salesforce, Zendesk, Intercom, QuickBooks, Xero
- **Batch Operations**: Support for bulk actions
- **Webhooks**: Real-time updates from connectors
- **Rate Limiting**: Automatic rate limit handling
- **Retry Logic**: Automatic retries with backoff

## Status

✅ **COMPLETE** - All requirements met:
- ✅ Microsoft 365 connector implemented
- ✅ GitHub connector implemented
- ✅ Shopify connector implemented
- ✅ Registry integration complete
- ✅ Comprehensive tests written
- ✅ Documentation complete

---

*Last Updated: Phase 8 Implementation*
*Version: 1.0*
