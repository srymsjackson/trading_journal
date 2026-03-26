import { requireSupabaseClient } from '../../lib/supabase'
import { hydrateCheckpointState } from './checkpoints'
import type { ImportReviewItem, ImportRun, ImportRunSummary } from '../../types/import'

export interface ImportReviewListItem extends ImportReviewItem {
  runStartedAt: string | null
  executionIds: string[]
  symbol: string | null
  tradeDate: string | null
}

export interface ImportExecutionViewerItem {
  id: string
  source: string
  sourceExecutionId: string
  sourceOrderId: string | null
  sourcePositionId: string | null
  symbol: string
  side: string
  quantity: number
  price: number
  fee: number
  executedAt: string
  status: string
  sequence: number
  raw: unknown
}

export interface ImportReviewDashboardData {
  importedSuccessfully: number
  needsReview: number
  failedRows: number
  duplicateRowsSkipped: number
  recentRuns: ImportRun[]
  reviewItems: ImportReviewListItem[]
}

export interface TradovateConnectionSummary {
  id: string
  label: string
  status: string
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

function hydrateImportReviewItem(row: Record<string, unknown>): ImportReviewListItem {
  const payload = (row.payload as Record<string, unknown> | null) ?? {}
  const issues = Array.isArray(payload.issues) ? payload.issues : []
  const draft = payload.draft && typeof payload.draft === 'object' ? (payload.draft as Record<string, unknown>) : null
  const executionIds = Array.isArray(payload.executionIds)
    ? payload.executionIds.map((value) => String(value))
    : []

  return {
    id: String(row.id),
    userId: String(row.user_id),
    runId: String(row.run_id),
    connectionId: (row.connection_id as string | null) ?? null,
    reviewDedupKey: String(row.review_dedup_key),
    source: row.source as ImportReviewItem['source'],
    status: row.status as ImportReviewItem['status'],
    severity: row.severity as ImportReviewItem['severity'],
    reasonCode: String(row.reason_code),
    message: String(row.message),
    payload: {
      ...payload,
      issues,
    },
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    runStartedAt: (row.import_runs as { started_at?: string } | null)?.started_at ?? null,
    executionIds,
    symbol: draft && typeof draft.symbol === 'string' ? draft.symbol : null,
    tradeDate: draft && typeof draft.tradeDate === 'string' ? draft.tradeDate : null,
  }
}

async function getImportedTradeCount(userId: string) {
  const supabase = requireSupabaseClient()
  const { count, error } = await supabase
    .from('trades')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('is_auto_imported', true)
    .eq('import_status', 'auto_imported')

  if (error) {
    throw error
  }

  return count ?? 0
}

async function getPendingReviewCount(userId: string) {
  const supabase = requireSupabaseClient()
  const { count, error } = await supabase
    .from('import_review_items')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'pending')
    .neq('reason_code', 'csv_row_invalid')

  if (error) {
    throw error
  }

  return count ?? 0
}

async function getFailedRowCount(userId: string) {
  const supabase = requireSupabaseClient()
  const { count, error } = await supabase
    .from('import_review_items')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'pending')
    .eq('reason_code', 'csv_row_invalid')

  if (error) {
    throw error
  }

  return count ?? 0
}

export async function getImportReviewDashboard(userId: string): Promise<ImportReviewDashboardData> {
  const supabase = requireSupabaseClient()
  const [runsResult, reviewItemsResult, importedSuccessfully, needsReview, failedRows] = await Promise.all([
    supabase.from('import_runs').select('*').eq('user_id', userId).order('started_at', { ascending: false }).limit(12),
    supabase
      .from('import_review_items')
      .select('*, import_runs(started_at)')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(20),
    getImportedTradeCount(userId),
    getPendingReviewCount(userId),
    getFailedRowCount(userId),
  ])

  if (runsResult.error) {
    throw runsResult.error
  }

  if (reviewItemsResult.error) {
    throw reviewItemsResult.error
  }

  const recentRuns = (runsResult.data ?? []).map((row) => hydrateImportRun(row as Record<string, unknown>))
  const reviewItems = (reviewItemsResult.data ?? []).map((row) =>
    hydrateImportReviewItem(row as Record<string, unknown>),
  )
  const duplicateRowsSkipped = recentRuns.reduce(
    (total, run) => total + (run.summary?.duplicateCount ?? 0),
    0,
  )

  return {
    importedSuccessfully,
    needsReview,
    failedRows,
    duplicateRowsSkipped,
    recentRuns,
    reviewItems,
  }
}

export async function getTradeSourceExecutions(tradeId: string, userId: string) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('trade_execution_links')
    .select('sequence, import_execution:import_executions(*)')
    .eq('user_id', userId)
    .eq('trade_id', tradeId)
    .order('sequence', { ascending: true })

  if (error) {
    throw error
  }

  return (data ?? []).flatMap((row) => {
    const importExecution = row.import_execution as unknown as Record<string, unknown> | null

    if (!importExecution) {
      return []
    }

    return [
      {
        id: String(importExecution.id),
        source: String(importExecution.source),
        sourceExecutionId: String(importExecution.source_execution_id),
        sourceOrderId: (importExecution.source_order_id as string | null) ?? null,
        sourcePositionId: (importExecution.source_position_id as string | null) ?? null,
        symbol: String(importExecution.symbol),
        side: String(importExecution.side),
        quantity: Number(importExecution.quantity),
        price: Number(importExecution.price),
        fee: Number(importExecution.fee),
        executedAt: String(importExecution.executed_at),
        status: String(importExecution.status),
        sequence: Number(row.sequence),
        raw: importExecution.raw_payload,
      } satisfies ImportExecutionViewerItem,
    ]
  })
}

export async function getTradovateConnection(userId: string) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('import_connections')
    .select('id, label, status')
    .eq('user_id', userId)
    .eq('source', 'tradovate')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (!data) {
    return null
  }

  return {
    id: String(data.id),
    label: String(data.label),
    status: String(data.status),
  } satisfies TradovateConnectionSummary
}