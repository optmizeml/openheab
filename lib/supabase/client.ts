import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    // Return a mock client in development that throws helpful errors
    if (process.env.NODE_ENV === 'development') {
      return {
        auth: {
          getUser: async () => ({ data: { user: null }, error: { message: 'Supabase not configured' } }),
          signInWithPassword: async () => ({ error: { message: 'Supabase not configured. Check /setup' } }),
          signUp: async () => ({ error: { message: 'Supabase not configured. Check /setup' } }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              single: () => Promise.resolve({ data: null, error: { message: 'Supabase not configured' } }),
            }),
          }),
        }),
        rpc: async () => ({ data: null, error: { message: 'Supabase not configured' } }),
      } as any
    }
    throw new Error(
      'Missing Supabase environment variables. Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY'
    )
  }

  return createBrowserClient(supabaseUrl, supabaseAnonKey)
}
