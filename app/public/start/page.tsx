/**
 * PUBLIC — Minimal redirect page to /public/install.
 */

import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

export default function PublicStartPage() {
  redirect('/public/install')
}
