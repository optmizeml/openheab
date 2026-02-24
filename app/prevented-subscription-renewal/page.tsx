/**
 * PHASE 6: Organic Discovery Index
 * 
 * Problem type page: /prevented-subscription-renewal
 * Aggregates real incidents for SEO
 */

import { createClient } from '@/lib/supabase/server'
import { Card, CardContent } from '@/components/ui/card'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

export default async function SubscriptionRenewalPage() {
  const supabase = await createClient()
  
  // Get recent incidents of this type
  const { data: incidents } = await supabase
    .from('incident_pages')
    .select('id, generalized_description, public_token, created_at')
    .eq('prevented_category', 'subscription_renewal')
    .order('created_at', { ascending: false })
    .limit(10)
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-indigo-50/50">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <h1 className="text-4xl font-bold text-slate-900 mb-4">
          Subscription Renewals Prevented
        </h1>
        <p className="text-xl text-slate-700 mb-8">
          ExecutionOS automatically stops unwanted subscription renewals before they bill.
        </p>
        
        {incidents && incidents.length > 0 ? (
          <div className="space-y-4 mb-8">
            {incidents.map((incident) => (
              <Card key={incident.id}>
                <CardContent className="p-4">
                  <p className="text-slate-700 mb-2">{incident.generalized_description}</p>
                  <Link
                    href={`/prevented/${incident.public_token}`}
                    className="text-sm text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    See how it was confirmed
                    <ArrowRight className="h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-6 text-center text-slate-600">
              No incidents yet. Check back soon.
            </CardContent>
          </Card>
        )}
        
        <div className="text-center">
          <Link
            href="/auth/login"
            className="inline-block px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg"
          >
            Get this protection for your accounts
          </Link>
        </div>
      </div>
    </div>
  )
}
