/**
 * Page introspection: current URL, title, forms, CTAs, login indicators.
 * When a paired session exists, this data can be fetched from the browser/extension;
 * buildBrowserPlan uses it to generate steps with real selectors instead of placeholders.
 */

export interface IntrospectionFormField {
  name: string
  type: string
  selector: string
  label?: string
  placeholder?: string
}

export interface IntrospectionForm {
  submitButton?: { text: string; selector: string; role?: string }
  fields: IntrospectionFormField[]
}

export interface IntrospectionCTA {
  text: string
  selector: string
  role?: string
  href?: string
}

export interface PageIntrospection {
  url: string
  title?: string
  forms?: IntrospectionForm[]
  ctas?: IntrospectionCTA[]
  loginIndicators?: {
    hasEmailField: boolean
    hasPasswordField: boolean
    emailSelector?: string
    passwordSelector?: string
    submitText?: string
    submitSelector?: string
  }
}

/**
 * When paired session exists, fetch introspection from browser/extension.
 * Returns null if not available (e.g. no API yet or session not paired).
 */
export async function fetchPageIntrospection(
  _identityId: string,
  _browserSessionId: string
): Promise<PageIntrospection | null> {
  // Extension/Playwright pushes via POST /api/browser/introspect; we read from session store.
  return null
}

export interface GetPageIntrospectionParams {
  userId: string
  threadId?: string
  runId?: string
}

export interface GetPageIntrospectionResult {
  introspection: PageIntrospection | null
  paired: boolean
  needsYou?: 'pair_browser'
}

/**
 * Server-side: get latest page introspection for the user's paired browser session.
 * Uses same store as GET /api/browser/introspect (browser_sessions.metadata.introspection).
 * Returns null introspection and needsYou: 'pair_browser' when no paired session.
 */
export async function getPageIntrospection(
  params: GetPageIntrospectionParams
): Promise<GetPageIntrospectionResult> {
  const { userId } = params
  try {
    const { createClient } = await import('@/lib/supabase/server')
    const { getDefaultIdentity } = await import('@/lib/executeos/identity/vault')
    const supabase = await createClient()
    const identity = await getDefaultIdentity(userId)
    if (!identity) {
      return { introspection: null, paired: false, needsYou: 'pair_browser' }
    }

    const { data: session, error } = await supabase
      .from('browser_sessions')
      .select('id, metadata')
      .eq('identity_id', identity.id)
      .eq('status', 'paired')
      .order('last_seen_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error || !session) {
      return { introspection: null, paired: false, needsYou: 'pair_browser' }
    }

    const introspection = (session.metadata as Record<string, unknown>)?.introspection as PageIntrospection | null ?? null
    return {
      introspection: introspection || null,
      paired: true,
      needsYou: introspection ? undefined : 'pair_browser',
    }
  } catch {
    return { introspection: null, paired: false, needsYou: 'pair_browser' }
  }
}
