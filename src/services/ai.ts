import { requireSupabaseClient } from '../lib/supabase'
import type { AiCompanionRequest, AiCompanionResponse } from '../types/ai'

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
    throw new Error('Your session is no longer valid. Sign in again and retry the AI companion.')
  }

  return session.access_token
}

export async function askJournalCompanion(payload: AiCompanionRequest) {
  const supabase = requireSupabaseClient()
  const accessToken = await getAccessToken()
  const { data, error } = await supabase.functions.invoke('journal-ai', {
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
        const cloned = response.clone()
        const json = (await cloned.json()) as { error?: string; details?: string; message?: string }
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
    throw new Error('The AI companion returned an invalid response.')
  }

  return data as AiCompanionResponse
}
