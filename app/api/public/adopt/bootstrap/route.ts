/**
 * PUBLIC — Adoption bootstrap endpoint.
 * Returns minimal docker/env/docs for mirror-worker adoption.
 * No auth, no tracking, no pricing.
 */

import { NextRequest, NextResponse } from 'next/server'

export const ROUTE_CLASS = 'EVIDENCE_INFRA' as const
export const dynamic = 'force-dynamic'

const SYSTEM_DOCS: Record<string, { docker: string; env: string[]; docs: string }> = {
  jira: {
    docker: 'docker run -d --name executionos-mirror-jira -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e JIRA_BASE_URL=${JIRA_BASE_URL} -e JIRA_API_TOKEN=${JIRA_API_TOKEN} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'JIRA_BASE_URL', 'JIRA_API_TOKEN'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  zendesk: {
    docker: 'docker run -d --name executionos-mirror-zendesk -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e ZENDESK_SUBDOMAIN=${ZENDESK_SUBDOMAIN} -e ZENDESK_EMAIL=${ZENDESK_EMAIL} -e ZENDESK_API_TOKEN=${ZENDESK_API_TOKEN} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'ZENDESK_SUBDOMAIN', 'ZENDESK_EMAIL', 'ZENDESK_API_TOKEN'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  slack: {
    docker: 'docker run -d --name executionos-mirror-slack -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e SLACK_BOT_TOKEN=${SLACK_BOT_TOKEN} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'SLACK_BOT_TOKEN'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  salesforce: {
    docker: 'docker run -d --name executionos-mirror-salesforce -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e SALESFORCE_INSTANCE_URL=${SALESFORCE_INSTANCE_URL} -e SALESFORCE_USERNAME=${SALESFORCE_USERNAME} -e SALESFORCE_PASSWORD=${SALESFORCE_PASSWORD} -e SALESFORCE_SECURITY_TOKEN=${SALESFORCE_SECURITY_TOKEN} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'SALESFORCE_INSTANCE_URL', 'SALESFORCE_USERNAME', 'SALESFORCE_PASSWORD', 'SALESFORCE_SECURITY_TOKEN'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  okta: {
    docker: 'docker run -d --name executionos-mirror-okta -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e OKTA_DOMAIN=${OKTA_DOMAIN} -e OKTA_API_TOKEN=${OKTA_API_TOKEN} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'OKTA_DOMAIN', 'OKTA_API_TOKEN'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  google: {
    docker: 'docker run -d --name executionos-mirror-google -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e GOOGLE_SERVICE_ACCOUNT_KEY=${GOOGLE_SERVICE_ACCOUNT_KEY} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'GOOGLE_SERVICE_ACCOUNT_KEY'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  stripe: {
    docker: 'docker run -d --name executionos-mirror-stripe -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e STRIPE_SECRET_KEY=${STRIPE_SECRET_KEY} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'STRIPE_SECRET_KEY'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
  microsoft: {
    docker: 'docker run -d --name executionos-mirror-microsoft -e EXECUTIONOS_API_URL=${EXECUTIONOS_API_URL} -e EXECUTIONOS_ORG_ID=${EXECUTIONOS_ORG_ID} -e MICROSOFT_TENANT_ID=${MICROSOFT_TENANT_ID} -e MICROSOFT_CLIENT_ID=${MICROSOFT_CLIENT_ID} -e MICROSOFT_CLIENT_SECRET=${MICROSOFT_CLIENT_SECRET} executionos/mirror-worker:latest',
    env: ['EXECUTIONOS_API_URL', 'EXECUTIONOS_ORG_ID', 'MICROSOFT_TENANT_ID', 'MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    docs: '/docs/adoption-pack/mirror-worker',
  },
}

export async function GET(request: NextRequest) {
  const system = request.nextUrl.searchParams.get('system')?.toLowerCase()
  if (!system || !SYSTEM_DOCS[system]) {
    return NextResponse.json(
      { error: 'Invalid system', available: Object.keys(SYSTEM_DOCS) },
      { status: 400, headers: { 'Cache-Control': 'public, max-age=3600' } }
    )
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VERCEL_URL || 'https://app.executeos.com'
  const docs = SYSTEM_DOCS[system]

  return NextResponse.json(
    {
      system,
      docker_command: docs.docker,
      env_keys: docs.env,
      docs_url: `${baseUrl}${docs.docs}`,
    },
    { headers: { 'Cache-Control': 'public, max-age=3600' } }
  )
}
