import { requireSupabaseClient } from '../../../../lib/supabase'
import type { TradovateSyncRequest, TradovateSyncResponse } from './types'

async function getAccessToken() {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase.auth.getSession()

  if (error) {
    throw error
  }

  let session = data.session

  if (session?.expires_at && session.expires_at * 1000 <= Date.now() + 60_000) {
    const refreshResult = await supabase.auth.refreshSession()

    if (refreshResult.error) {
      throw refreshResult.error
    }

    session = refreshResult.data.session
  }

  if (!session?.access_token) {
    throw new Error('Your session is no longer valid. Sign in again before syncing Tradovate.')
  }

  return session.access_token
}

export async function fetchTradovateSnapshot(payload: TradovateSyncRequest) {
  const supabase = requireSupabaseClient()
  const accessToken = await getAccessToken()
  const { data, error } = await supabase.functions.invoke('tradovate-sync', {
    body: payload,
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (error) {
    const functionError = error as Error & {
      context?: Response
    }

    if (functionError.context instanceof Response) {
      const response = functionError.context
      let details = ''

      try {
        const json = (await response.clone().json()) as { error?: string; details?: string; message?: string }
        details = json.error ?? json.details ?? json.message ?? ''
      } catch {
        try {
          details = (await response.text()).trim()
        } catch {
          details = ''
        }
      }

      throw new Error(details || error.message)
    }

    throw error
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Tradovate sync returned an invalid response.')
  }

  return data as TradovateSyncResponse
}