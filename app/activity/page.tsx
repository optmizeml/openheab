/**
 * Legacy activity - redirect to app
 */

import { redirect } from 'next/navigation'

export default async function ActionsPage() {
  redirect('/app')
}
