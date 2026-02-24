/**
 * Legacy settings - redirect to account
 */

import { redirect } from 'next/navigation'

export default async function SettingsPage() {
  redirect('/account')
}
