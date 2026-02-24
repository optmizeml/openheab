import { redirect } from 'next/navigation'

/**
 * Old home page - redirect to ExecuteOS homepage
 */
export default async function HomePage() {
  redirect('/')
}
