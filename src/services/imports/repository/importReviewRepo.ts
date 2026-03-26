import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabaseClient } from '../../../lib/supabase'
import type { ImportReviewItem, ImportSource, ReviewSeverity } from '../../../types/import'

function getSupabaseClient(supabaseClient?: SupabaseClient) {
  return supabaseClient ?? requireSupabaseClient()
}

export interface NewImportReviewItem {
  userId: string
  runId: string
  connectionId: string | null
  reviewDedupKey: string
  source: ImportSource
  severity: ReviewSeverity
  reasonCode: string
  message: string
  payload: Record<string, unknown>
}

function hydrateImportReviewItem(row: Record<string, unknown>): ImportReviewItem {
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
    payload: (row.payload as Record<string, unknown>) ?? {},
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }
}

export async function createImportReviewItems(items: NewImportReviewItem[], supabaseClient?: SupabaseClient) {
  if (items.length === 0) {
    return []
  }

  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('import_review_items')
    .upsert(
      items.map((item) => ({
        user_id: item.userId,
        run_id: item.runId,
        connection_id: item.connectionId,
        review_dedup_key: item.reviewDedupKey,
        source: item.source,
        severity: item.severity,
        reason_code: item.reasonCode,
        message: item.message,
        payload: item.payload,
      })),
      {
        onConflict: 'user_id,review_dedup_key',
      },
    )
    .select('*')

  if (error) {
    throw error
  }

  return (data ?? []).map((row) => hydrateImportReviewItem(row as Record<string, unknown>))
}