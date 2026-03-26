import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabaseClient } from '../../../lib/supabase'
import type {
  CanonicalExecution,
  ImportExecution,
  ImportStatus,
  NormalizationNote,
  ValidationIssue,
} from '../../../types/import'

function getSupabaseClient(supabaseClient?: SupabaseClient) {
  return supabaseClient ?? requireSupabaseClient()
}

export interface NewImportExecutionRecord {
  userId: string
  runId: string
  connectionId: string | null
  execution: CanonicalExecution
  dedupKey: string
  validationIssues?: ValidationIssue[]
  normalizationNotes?: NormalizationNote[]
}

function hydrateImportExecution(row: Record<string, unknown>): ImportExecution {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    runId: String(row.run_id),
    connectionId: (row.connection_id as string | null) ?? null,
    source: row.source as ImportExecution['source'],
    sourceAccountId: String(row.source_account_id),
    sourceExecutionId: String(row.source_execution_id),
    sourceOrderId: (row.source_order_id as string | null) ?? null,
    sourcePositionId: (row.source_position_id as string | null) ?? null,
    symbol: String(row.symbol),
    side: row.side as ImportExecution['side'],
    quantity: Number(row.quantity),
    price: Number(row.price),
    fee: Number(row.fee),
    executedAt: String(row.executed_at),
    currency: (row.currency as string | null) ?? null,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    raw: row.raw_payload,
    status: row.status as ImportStatus,
    dedupKey: String(row.dedup_key),
    validationIssues: (row.validation_issues as ValidationIssue[]) ?? [],
    normalizationNotes: (row.normalization_notes as NormalizationNote[]) ?? [],
    createdAt: String(row.created_at),
  }
}

export async function findImportExecutionsByDedupKeys(userId: string, dedupKeys: string[], supabaseClient?: SupabaseClient) {
  if (dedupKeys.length === 0) {
    return []
  }

  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('import_executions')
    .select('*')
    .eq('user_id', userId)
    .in('dedup_key', dedupKeys)

  if (error) {
    throw error
  }

  return (data ?? []).map((row) => hydrateImportExecution(row as Record<string, unknown>))
}

export async function insertImportExecutions(records: NewImportExecutionRecord[], supabaseClient?: SupabaseClient) {
  if (records.length === 0) {
    return []
  }

  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('import_executions')
    .upsert(
      records.map((record) => ({
        user_id: record.userId,
        run_id: record.runId,
        connection_id: record.connectionId,
        source: record.execution.source,
        source_account_id: record.execution.sourceAccountId,
        source_execution_id: record.execution.sourceExecutionId,
        source_order_id: record.execution.sourceOrderId,
        source_position_id: record.execution.sourcePositionId,
        symbol: record.execution.symbol,
        side: record.execution.side,
        quantity: record.execution.quantity,
        price: record.execution.price,
        fee: record.execution.fee,
        executed_at: record.execution.executedAt,
        currency: record.execution.currency,
        metadata: record.execution.metadata,
        raw_payload: record.execution.raw,
        status: 'pending',
        dedup_key: record.dedupKey,
        validation_issues: record.validationIssues ?? [],
        normalization_notes: record.normalizationNotes ?? [],
      })),
      {
        onConflict: 'user_id,dedup_key',
        ignoreDuplicates: true,
      },
    )
    .select('*')

  if (error) {
    throw error
  }

  return (data ?? []).map((row) => hydrateImportExecution(row as Record<string, unknown>))
}

export async function updateImportExecutionStatus(ids: string[], status: ImportStatus, supabaseClient?: SupabaseClient) {
  if (ids.length === 0) {
    return
  }

  const supabase = getSupabaseClient(supabaseClient)
  const { error } = await supabase.from('import_executions').update({ status }).in('id', ids)

  if (error) {
    throw error
  }
}