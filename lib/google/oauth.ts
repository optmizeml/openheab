import { google } from 'googleapis'
import { createServiceClient } from '@/lib/supabase/service'

export async function getGoogleOAuthClient(userId: string) {
  const supabase = createServiceClient()

  const { data: oauth } = await supabase
    .from('oauth_connections')
    .select('access_token, refresh_token, token_expires_at')
    .eq('user_id', userId)
    .eq('provider', 'google')
    .single()

  if (!oauth) {
    throw new Error('Google account not connected')
  }

  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  )

  oauth2Client.setCredentials({
    access_token: oauth.access_token,
    refresh_token: oauth.refresh_token,
  })

  // Check if token needs refresh
  if (oauth.token_expires_at && new Date(oauth.token_expires_at) < new Date()) {
    try {
      const { credentials } = await oauth2Client.refreshAccessToken()

      if (credentials.access_token && credentials.refresh_token) {
        // Update tokens in database
        await supabase
          .from('oauth_connections')
          .update({
            access_token: credentials.access_token,
            refresh_token: credentials.refresh_token,
            token_expires_at: credentials.expiry_date 
              ? new Date(credentials.expiry_date).toISOString()
              : null,
          })
          .eq('user_id', userId)
          .eq('provider', 'google')

        oauth2Client.setCredentials({
          access_token: credentials.access_token,
          refresh_token: credentials.refresh_token,
        })
      }
    } catch (error) {
      console.error('Token refresh failed:', error)
      throw new Error('Failed to refresh Google token. Please reconnect your account.')
    }
  }

  return oauth2Client
}
