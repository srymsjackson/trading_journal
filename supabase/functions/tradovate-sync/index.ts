import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import {
  fetchTradovateSnapshot,
  type TradovateConnectionConfig,
  type TradovateFunctionRequest,
} from '../_shared/tradovate.ts'

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')

    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse(500, { error: 'Supabase environment variables are not configured for tradovate-sync.' })
    }

    const authHeader = request.headers.get('Authorization') ?? ''
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    })

    const { data: authData, error: authError } = await supabase.auth.getUser()
    if (authError || !authData.user) {
      return jsonResponse(401, { error: 'Unauthorized.' })
    }

    const body = await request.json()
    if (!isRecord(body)) {
      return jsonResponse(400, { error: 'Request body must be an object.' })
    }

    const payload = body as unknown as TradovateFunctionRequest
    if (!payload.connectionId) {
      return jsonResponse(400, { error: 'connectionId is required.' })
    }

    const { data: connectionRow, error: connectionError } = await supabase
      .from('import_connections')
      .select('id, user_id, source, config, checkpoint_state')
      .eq('id', payload.connectionId)
      .eq('user_id', authData.user.id)
      .eq('source', 'tradovate')
      .single()

    if (connectionError || !connectionRow) {
      return jsonResponse(404, { error: 'Tradovate connection not found.' })
    }

    const config = isRecord(connectionRow.config) ? (connectionRow.config as TradovateConnectionConfig) : {}
    const checkpoint = isRecord(connectionRow.checkpoint_state)
      ? (connectionRow.checkpoint_state as Record<string, unknown>)
      : null
    const snapshot = await fetchTradovateSnapshot(payload, config, checkpoint)

    if (snapshot.refreshedConfig) {
      const { error: updateError } = await supabase
        .from('import_connections')
        .update({
          config: snapshot.refreshedConfig,
        })
        .eq('id', payload.connectionId)
        .eq('user_id', authData.user.id)

      if (updateError) {
        return jsonResponse(500, { error: updateError.message })
      }
    }

    return jsonResponse(200, {
      source: 'tradovate',
      checkpoint: snapshot.checkpoint,
      polledAccountIds: snapshot.polledAccountIds,
      fills: snapshot.fills,
      orders: snapshot.orders,
      executions: snapshot.executions,
      assumptions: snapshot.assumptions,
    })
  } catch (error) {
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : 'Tradovate sync failed unexpectedly.',
    })
  }
})