import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import {
  fetchTradovateSnapshot,
  type TradovateConnectionConfig,
  type TradovateFunctionRequest,
} from '../_shared/tradovate.ts'
import { adaptTradovateSnapshot } from '../../../src/services/imports/adapters/tradovate/tradovateAdapter.ts'
import { hydrateCheckpointState } from '../../../src/services/imports/checkpoints.ts'
import { runImportPipeline } from '../../../src/services/imports/pipeline/importPipeline.ts'
import { createImportRun, failImportRun } from '../../../src/services/imports/repository/importRunsRepo.ts'
import type { ImportRunSummary } from '../../../src/types/import.ts'

interface ImportConnectionRow {
  id: string
  user_id: string
  config: Record<string, unknown>
  checkpoint_state: Record<string, unknown> | null
  sync_frequency_minutes: number
  sync_enabled: boolean
  next_scheduled_sync_at: string | null
  sync_lock_expires_at: string | null
  sync_failure_count: number
}

const LOCK_MINUTES = Number(Deno.env.get('TRADOVATE_SYNC_LOCK_MINUTES') ?? '15')
const DEFAULT_BATCH_SIZE = Number(Deno.env.get('TRADOVATE_SYNC_BATCH_SIZE') ?? '10')
const MAX_BACKOFF_MINUTES = Number(Deno.env.get('TRADOVATE_MAX_BACKOFF_MINUTES') ?? '60')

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

function addMinutes(timestamp: string, minutes: number) {
  return new Date(new Date(timestamp).getTime() + minutes * 60_000).toISOString()
}

function normalizeConnectionRow(row: Record<string, unknown>): ImportConnectionRow {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    config: isRecord(row.config) ? row.config : {},
    checkpoint_state: isRecord(row.checkpoint_state) ? row.checkpoint_state : null,
    sync_frequency_minutes: Number(row.sync_frequency_minutes ?? 5),
    sync_enabled: Boolean(row.sync_enabled),
    next_scheduled_sync_at: typeof row.next_scheduled_sync_at === 'string' ? row.next_scheduled_sync_at : null,
    sync_lock_expires_at: typeof row.sync_lock_expires_at === 'string' ? row.sync_lock_expires_at : null,
    sync_failure_count: Number(row.sync_failure_count ?? 0),
  }
}

function isDueConnection(connection: ImportConnectionRow, now: string) {
  const dueAt = connection.next_scheduled_sync_at
  const lockExpiresAt = connection.sync_lock_expires_at

  if (!connection.sync_enabled) {
    return false
  }

  if (lockExpiresAt && lockExpiresAt > now) {
    return false
  }

  return !dueAt || dueAt <= now
}

function buildFailureSummary(): ImportRunSummary {
  return {
    fetchedCount: 0,
    persistedCount: 0,
    importedCount: 0,
    skippedCount: 0,
    duplicateCount: 0,
    needsReviewCount: 0,
    reviewCount: 0,
    failedCount: 0,
  }
}

function getBackoffMinutes(connection: ImportConnectionRow) {
  const base = Math.max(1, connection.sync_frequency_minutes)
  const multiplier = 2 ** Math.min(connection.sync_failure_count, 4)
  return Math.min(base * multiplier, MAX_BACKOFF_MINUTES)
}

function getSchedulerSecret(request: Request) {
  return request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '').trim() ?? request.headers.get('x-cron-secret')?.trim() ?? ''
}

async function claimConnection(
  supabase: ReturnType<typeof createClient>,
  connection: ImportConnectionRow,
  now: string,
) {
  const lockExpiresAt = addMinutes(now, LOCK_MINUTES)
  const { data, error } = await supabase
    .from('import_connections')
    .update({
      sync_lock_expires_at: lockExpiresAt,
      last_sync_attempt_at: now,
    })
    .eq('id', connection.id)
    .eq('source', 'tradovate')
    .eq('sync_enabled', true)
    .or(`sync_lock_expires_at.is.null,sync_lock_expires_at.lte.${now}`)
    .select('id, user_id, config, checkpoint_state, sync_frequency_minutes, sync_enabled, next_scheduled_sync_at, sync_lock_expires_at, sync_failure_count')
    .maybeSingle()

  if (error) {
    throw error
  }

  return data ? normalizeConnectionRow(data as Record<string, unknown>) : null
}

async function releaseConnectionAfterSuccess(
  supabase: ReturnType<typeof createClient>,
  connection: ImportConnectionRow,
  now: string,
) {
  const nextScheduledSyncAt = addMinutes(now, connection.sync_frequency_minutes)
  const { error } = await supabase
    .from('import_connections')
    .update({
      sync_lock_expires_at: null,
      next_scheduled_sync_at: nextScheduledSyncAt,
      sync_failure_count: 0,
      status: 'active',
      last_error: null,
    })
    .eq('id', connection.id)

  if (error) {
    throw error
  }
}

async function releaseConnectionAfterFailure(
  supabase: ReturnType<typeof createClient>,
  connection: ImportConnectionRow,
  errorMessage: string,
  now: string,
) {
  const nextScheduledSyncAt = addMinutes(now, getBackoffMinutes(connection))
  const { error } = await supabase
    .from('import_connections')
    .update({
      sync_lock_expires_at: null,
      next_scheduled_sync_at: nextScheduledSyncAt,
      sync_failure_count: connection.sync_failure_count + 1,
      status: 'error',
      last_error: errorMessage,
    })
    .eq('id', connection.id)

  if (error) {
    throw error
  }
}

async function recordFetchFailure(
  supabase: ReturnType<typeof createClient>,
  connection: ImportConnectionRow,
  errorMessage: string,
) {
  const checkpointBefore = hydrateCheckpointState(connection.checkpoint_state)
  const run = await createImportRun({
    userId: connection.user_id,
    source: 'tradovate',
    mode: 'scheduled',
    connectionId: connection.id,
    checkpointBefore,
  }, supabase)

  await failImportRun({
    runId: run.id,
    errorMessage,
    summary: buildFailureSummary(),
    finishedAt: new Date().toISOString(),
  }, supabase)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const schedulerSecret = Deno.env.get('TRADOVATE_SYNC_CRON_SECRET')
    if (!schedulerSecret) {
      return jsonResponse(500, { error: 'TRADOVATE_SYNC_CRON_SECRET is not configured.' })
    }

    if (getSchedulerSecret(request) !== schedulerSecret) {
      return jsonResponse(401, { error: 'Unauthorized scheduler request.' })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(500, { error: 'Supabase service role configuration is missing for tradovate-auto-sync.' })
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey)
    const body = request.method === 'POST' ? await request.json().catch(() => ({})) : {}
    const limit = isRecord(body) && typeof body.limit === 'number' ? body.limit : DEFAULT_BATCH_SIZE
    const now = new Date().toISOString()
    const { data, error } = await supabase
      .from('import_connections')
      .select('id, user_id, config, checkpoint_state, sync_frequency_minutes, sync_enabled, next_scheduled_sync_at, sync_lock_expires_at, sync_failure_count')
      .eq('source', 'tradovate')
      .eq('sync_enabled', true)
      .order('next_scheduled_sync_at', { ascending: true, nullsFirst: true })
      .limit(Math.max(limit * 3, limit))

    if (error) {
      return jsonResponse(500, { error: error.message })
    }

    const candidates = (data ?? [])
      .map((row) => normalizeConnectionRow(row as Record<string, unknown>))
      .filter((connection) => isDueConnection(connection, now))
      .slice(0, limit)

    let attempted = 0
    let succeeded = 0
    let failed = 0

    for (const candidate of candidates) {
      const claimed = await claimConnection(supabase, candidate, now)

      if (!claimed) {
        continue
      }

      attempted += 1
      let pipelineStarted = false

      try {
        const payload: TradovateFunctionRequest = {
          connectionId: claimed.id,
          mode: 'scheduled',
        }
        const snapshot = await fetchTradovateSnapshot(
          payload,
          claimed.config as TradovateConnectionConfig,
          claimed.checkpoint_state,
        )

        if (snapshot.refreshedConfig) {
          const { error: configError } = await supabase
            .from('import_connections')
            .update({ config: snapshot.refreshedConfig })
            .eq('id', claimed.id)

          if (configError) {
            throw configError
          }
        }

        const adapted = adaptTradovateSnapshot({
          source: 'tradovate',
          checkpoint: hydrateCheckpointState(snapshot.checkpoint),
          polledAccountIds: snapshot.polledAccountIds,
          fills: snapshot.fills,
          orders: snapshot.orders,
          executions: snapshot.executions,
          assumptions: snapshot.assumptions,
        })

        pipelineStarted = true

        await runImportPipeline({
          userId: claimed.user_id,
          source: 'tradovate',
          mode: 'scheduled',
          connectionId: claimed.id,
          checkpoint: hydrateCheckpointState(snapshot.checkpoint),
          polledAccountIds: snapshot.polledAccountIds,
          executions: adapted.executions,
          failedRows: adapted.failedRows,
          supabaseClient: supabase,
        })

        await releaseConnectionAfterSuccess(supabase, claimed, now)
        succeeded += 1
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Tradovate scheduled sync failed unexpectedly.'

        if (!pipelineStarted) {
          try {
            await recordFetchFailure(supabase, claimed, errorMessage)
          } catch {
            // Ignore secondary reporting errors so the scheduler can continue processing other connections.
          }
        }

        await releaseConnectionAfterFailure(supabase, claimed, errorMessage, now)
        failed += 1
      }
    }

    return jsonResponse(200, {
      attempted,
      succeeded,
      failed,
      skipped: candidates.length - attempted,
      checkedAt: now,
    })
  } catch (error) {
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : 'Tradovate auto-sync failed unexpectedly.',
    })
  }
})