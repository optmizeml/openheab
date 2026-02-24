/**
 * Legacy assignments - redirect to app
 */

import { redirect } from 'next/navigation'

export default async function AssignmentsPage() {
  redirect('/app')
}
