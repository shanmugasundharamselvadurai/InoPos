import { createBrowserClient } from '@supabase/ssr'
import { getSupabaseAnonKey, getSupabaseUrl } from './env'

export function createClient() {
  const url = getSupabaseUrl()
  const anonKey = getSupabaseAnonKey()

  return createBrowserClient(
    url,
    anonKey,
    {
      global: {
        headers: {
          apikey: anonKey,
        },
      },
    }
  )
}
