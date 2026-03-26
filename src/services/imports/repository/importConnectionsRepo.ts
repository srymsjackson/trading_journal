import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabaseClient } from '../../../lib/supabase'
import { getCheckpointHighWatermark } from '../checkpoints'
import type { ImportCheckpointState } from '../../../types/import'

function getSupabaseClient(supabaseClient?: SupabaseClient) {
  return supabaseClient ?? requireSupabaseClient()
}

export async function updateImportConnectionCheckpoint(input: {
  connectionId: string
  userId: string
  checkpoint: ImportCheckpointState
  completedAt: string
}, supabaseClient?: SupabaseClient) {
  const highWatermark = getCheckpointHighWatermark(input.checkpoint)
  const supabase = getSupabaseClient(supabaseClient)
  const { error } = await supabase
    .from('import_connections')
    .update({
      checkpoint_state: input.checkpoint,
      checkpoint_updated_at: input.completedAt,
      last_successful_sync_at: input.completedAt,
      last_synced_at: input.completedAt,
      last_execution_id: highWatermark?.executionId ?? null,
      last_execution_at: highWatermark?.executedAt ?? null,
      status: 'active',
      last_error: null,
    })
    .eq('id', input.connectionId)
    .eq('user_id', input.userId)

  if (error) {
    throw error
  }
}

export async function markImportConnectionError(input: {
  connectionId: string
  userId: string
  errorMessage: string
}, supabaseClient?: SupabaseClient) {
  const supabase = getSupabaseClient(supabaseClient)
  const { error } = await supabase
    .from('import_connections')
    .update({
      status: 'error',
      last_error: input.errorMessage,
    })
    .eq('id', input.connectionId)
    .eq('user_id', input.userId)

  if (error) {
    throw error
  }
}