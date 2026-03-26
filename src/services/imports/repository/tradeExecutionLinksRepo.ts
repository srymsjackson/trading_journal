import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabaseClient } from '../../../lib/supabase'

function getSupabaseClient(supabaseClient?: SupabaseClient) {
  return supabaseClient ?? requireSupabaseClient()
}

async function cleanupOrphanImportedTrades(tradeIds: string[], supabaseClient?: SupabaseClient) {
  if (tradeIds.length === 0) {
    return
  }

  const supabase = getSupabaseClient(supabaseClient)
  const { data: remainingLinks, error: linkError } = await supabase
    .from('trade_execution_links')
    .select('trade_id')
    .in('trade_id', tradeIds)

  if (linkError) {
    throw linkError
  }

  const remainingTradeIds = new Set((remainingLinks ?? []).map((row) => String(row.trade_id)))
  const orphanTradeIds = tradeIds.filter((tradeId) => !remainingTradeIds.has(tradeId))

  if (orphanTradeIds.length === 0) {
    return
  }

  const { error: deleteTradeError } = await supabase
    .from('trades')
    .delete()
    .in('id', orphanTradeIds)
    .eq('is_auto_imported', true)

  if (deleteTradeError) {
    throw deleteTradeError
  }
}

export interface NewTradeExecutionLink {
  userId: string
  tradeId: string
  importExecutionId: string
  sequence: number
}

export async function upsertTradeExecutionLinks(links: NewTradeExecutionLink[], supabaseClient?: SupabaseClient) {
  if (links.length === 0) {
    return
  }

  const supabase = getSupabaseClient(supabaseClient)
  const tradeId = links[0].tradeId
  const nextExecutionIds = links.map((link) => link.importExecutionId)
  const reassignedTradeIds = new Set<string>()

  const { data: existingLinks, error: selectError } = await supabase
    .from('trade_execution_links')
    .select('id, import_execution_id')
    .eq('trade_id', tradeId)

  if (selectError) {
    throw selectError
  }

  const staleLinkIds = ((existingLinks ?? []) as Array<{ id: string; import_execution_id: string }>)
    .filter((link) => !nextExecutionIds.includes(String(link.import_execution_id)))
    .map((link) => String(link.id))

  if (staleLinkIds.length > 0) {
    const { error: deleteError } = await supabase
      .from('trade_execution_links')
      .delete()
      .in('id', staleLinkIds)

    if (deleteError) {
      throw deleteError
    }
  }

  const { data: conflictingLinks, error: conflictingError } = await supabase
    .from('trade_execution_links')
    .select('id, trade_id')
    .in('import_execution_id', nextExecutionIds)
    .neq('trade_id', tradeId)

  if (conflictingError) {
    throw conflictingError
  }

  const conflictingLinkRows = (conflictingLinks ?? []) as Array<{ id: string; trade_id: string }>

  if (conflictingLinkRows.length > 0) {
    const { error: deleteConflictingError } = await supabase
      .from('trade_execution_links')
      .delete()
      .in('id', conflictingLinkRows.map((row) => row.id))

    if (deleteConflictingError) {
      throw deleteConflictingError
    }

    for (const row of conflictingLinkRows) {
      reassignedTradeIds.add(String(row.trade_id))
    }
  }

  const { error } = await supabase.from('trade_execution_links').upsert(
    links.map((link) => ({
      user_id: link.userId,
      trade_id: link.tradeId,
      import_execution_id: link.importExecutionId,
      sequence: link.sequence,
    })),
    {
      onConflict: 'trade_id,import_execution_id',
    },
  )

  if (error) {
    throw error
  }

  await cleanupOrphanImportedTrades(Array.from(reassignedTradeIds), supabaseClient)
}