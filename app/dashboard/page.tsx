import { redirect } from 'next/navigation'

/**
 * Old dashboard page - redirect to ExecuteOS homepage
 */
export default async function DashboardPage() {
  redirect('/')
}
