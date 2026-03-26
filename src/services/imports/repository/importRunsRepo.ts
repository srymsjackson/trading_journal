import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabaseClient } from '../../../lib/supabase'
import { hydrateCheckpointState } from '../checkpoints'
import type { ImportRun, ImportRunSummary } from '../../../types/import'

function getSupabaseClient(supabaseClient?: SupabaseClient) {
  return supabaseClient ?? requireSupabaseClient()
}

function hydrateImportRun(row: Record<string, unknown>): ImportRun {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    source: row.source as ImportRun['source'],
    mode: row.mode as ImportRun['mode'],
    status: row.status as ImportRun['status'],
    connectionId: (row.connection_id as string | null) ?? null,
    checkpointBefore: hydrateCheckpointState(row.checkpoint_before_state),
    checkpointAfter: hydrateCheckpointState(row.checkpoint_after_state),
    startedAt: String(row.started_at),
    finishedAt: (row.finished_at as string | null) ?? null,
    summary: (row.summary as ImportRunSummary | null) ?? null,
    errorMessage: (row.error_message as string | null) ?? null,
  }
}

export async function createImportRun(input: {
  userId: string
  source: ImportRun['source']
  mode: ImportRun['mode']
  connectionId: string | null
  checkpointBefore: ImportRun['checkpointBefore']
}, supabaseClient?: SupabaseClient) {
  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('import_runs')
    .insert({
      user_id: input.userId,
      source: input.source,
      mode: input.mode,
      connection_id: input.connectionId,
      checkpoint_before_state: input.checkpointBefore,
      status: 'running',
    })
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return hydrateImportRun(data as Record<string, unknown>)
}

export async function completeImportRun(input: {
  runId: string
  summary: ImportRunSummary
  checkpointAfter: ImportRun['checkpointAfter']
  finishedAt: string
}, supabaseClient?: SupabaseClient) {
  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('import_runs')
    .update({
      status: 'completed',
      summary: input.summary,
      checkpoint_after_state: input.checkpointAfter,
      finished_at: input.finishedAt,
    })
    .eq('id', input.runId)
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return hydrateImportRun(data as Record<string, unknown>)
}

export async function failImportRun(input: {
  runId: string
  errorMessage: string
  summary?: ImportRunSummary
  finishedAt: string
}, supabaseClient?: SupabaseClient) {
  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('import_runs')
    .update({
      status: 'failed',
      error_message: input.errorMessage,
      summary: input.summary ?? null,
      finished_at: input.finishedAt,
    })
    .eq('id', input.runId)
    .select('*')
    .single()

  if (error) {
    throw error
  }

  return hydrateImportRun(data as Record<string, unknown>)
}