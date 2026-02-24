import { redirect } from 'next/navigation'

/**
 * Old projects page - redirect to ExecuteOS homepage
 * Projects functionality replaced by Goals system
 */
export default async function ProjectsPage() {
  redirect('/')
}
