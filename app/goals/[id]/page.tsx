/**
 * Legacy goal page - redirect to new responsibility route
 */

import { redirect } from 'next/navigation'

export default async function LegacyGoalPage({
  params,
}: {
  params: { id: string }
}) {
  redirect(`/r/${params.id}`)
}
