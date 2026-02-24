/**
 * Legacy goals list - redirect to app
 */

import { redirect } from 'next/navigation'

export default async function GoalsPage() {
  redirect('/app')
}
