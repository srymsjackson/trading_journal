import type { SupabaseClient } from '@supabase/supabase-js'
import { createDefaultTradeInput } from '../../../constants/trading'
import { requireSupabaseClient } from '../../../lib/supabase'
import { deriveTradeFields, sanitizeTradeInput, tradeRecordToInput } from '../../../lib/tradeCalculations'
import type { ReconstructionResult, ReconstructedTradeDraft } from '../../../types/import'
import type { TradeInput, TradeRecord } from '../../../types/trade'
import { buildImportedTradeIdentity } from '../pipeline/importKeys'

function getSupabaseClient(supabaseClient?: SupabaseClient) {
  return supabaseClient ?? requireSupabaseClient()
}

function toNumber(value: unknown) {
  if (typeof value === 'number') {
    return value
  }

  if (typeof value === 'string' && value.length > 0) {
    return Number(value)
  }

  return 0
}

function toNullableNumber(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  if (typeof value === 'number') {
    return value
  }

  if (typeof value === 'string') {
    return Number(value)
  }

  return null
}

function toStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return []
  }

  return value.map((item) => String(item)).filter(Boolean)
}

function hydrateTrade(row: Record<string, unknown>): TradeRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    trade_date: String(row.trade_date),
    trade_time: (row.trade_time as string | null) ?? null,
    symbol: String(row.symbol),
    side: row.side as TradeRecord['side'],
    entry_price: toNumber(row.entry_price),
    exit_price: toNumber(row.exit_price),
    quantity: toNumber(row.quantity),
    stop_loss: toNullableNumber(row.stop_loss),
    take_profit: toNullableNumber(row.take_profit),
    fees: toNumber(row.fees),
    gross_pnl_override: toNullableNumber(row.gross_pnl_override),
    net_pnl_override: toNullableNumber(row.net_pnl_override),
    timeframe: String(row.timeframe),
    setup_type: String(row.setup_type),
    confidence_rating: toNumber(row.confidence_rating),
    mistake_flag: Boolean(row.mistake_flag),
    mistake_type: (row.mistake_type as string | null) ?? null,
    mistake_tags: toStringArray(row.mistake_tags),
    followed_plan: Boolean(row.followed_plan),
    trade_notes: (row.trade_notes as string | null) ?? null,
    mistake_notes: (row.mistake_notes as string | null) ?? null,
    tags: toStringArray(row.tags),
    screenshot_url: (row.screenshot_url as string | null) ?? null,
    screenshot_urls: toStringArray(row.screenshot_urls),
    account_label: (row.account_label as string | null) ?? null,
    market_condition: (row.market_condition as string | null) ?? null,
    gross_pnl: toNumber(row.gross_pnl),
    net_pnl: toNumber(row.net_pnl),
    risk_amount: toNullableNumber(row.risk_amount),
    r_multiple: toNullableNumber(row.r_multiple),
    risk_reward_ratio: toNullableNumber(row.risk_reward_ratio),
    result: row.result as TradeRecord['result'],
    import_source: (row.import_source as TradeRecord['import_source']) ?? null,
    import_status: (row.import_status as TradeRecord['import_status']) ?? null,
    external_trade_key: (row.external_trade_key as string | null) ?? null,
    external_account_id: (row.external_account_id as string | null) ?? null,
    imported_at: (row.imported_at as string | null) ?? null,
    last_synced_at: (row.last_synced_at as string | null) ?? null,
    is_auto_imported: Boolean(row.is_auto_imported),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function buildBaseTradeInput(draft: ReconstructedTradeDraft): TradeInput {
  const defaults = createDefaultTradeInput()
  const timeframe = typeof draft.metadata.timeframe === 'string' && draft.metadata.timeframe.trim().length > 0
    ? draft.metadata.timeframe.trim()
    : 'Imported'
  const setupType = typeof draft.metadata.setup_type === 'string' && draft.metadata.setup_type.trim().length > 0
    ? draft.metadata.setup_type.trim()
    : 'Imported'
  const accountLabel = typeof draft.metadata.account_label === 'string' && draft.metadata.account_label.trim().length > 0
    ? draft.metadata.account_label.trim()
    : null
  const marketCondition = typeof draft.metadata.market_condition === 'string' && draft.metadata.market_condition.trim().length > 0
    ? draft.metadata.market_condition.trim()
    : null

  return {
    ...defaults,
    trade_date: draft.tradeDate,
    trade_time: draft.tradeTime,
    symbol: draft.symbol,
    side: draft.side,
    entry_price: draft.entryPrice,
    exit_price: draft.exitPrice,
    quantity: draft.quantity,
    fees: draft.fees,
    timeframe,
    setup_type: setupType,
    account_label: accountLabel,
    market_condition: marketCondition,
  }
}

function mergeImportedFields(existing: TradeRecord, draft: ReconstructedTradeDraft) {
  const merged = tradeRecordToInput(existing)

  return {
    ...merged,
    trade_date: draft.tradeDate,
    trade_time: draft.tradeTime,
    symbol: draft.symbol,
    side: draft.side,
    entry_price: draft.entryPrice,
    exit_price: draft.exitPrice,
    quantity: draft.quantity,
    fees: draft.fees,
  }
}

function buildTradePayload(userId: string, input: TradeInput, draft: ReconstructedTradeDraft, importedAt: string) {
  const sanitized = sanitizeTradeInput(input)
  const derived = deriveTradeFields(sanitized)
  const timestamp = new Date().toISOString()

  return {
    user_id: userId,
    ...sanitized,
    ...derived,
    import_source: draft.source,
    import_status: 'auto_imported',
    external_trade_key: draft.externalTradeKey,
    external_account_id: draft.sourceAccountId,
    imported_at: importedAt,
    last_synced_at: timestamp,
    is_auto_imported: true,
  }
}

async function findExistingImportedTrade(userId: string, draft: ReconstructedTradeDraft, supabaseClient?: SupabaseClient) {
  const identity = buildImportedTradeIdentity(draft)
  const supabase = getSupabaseClient(supabaseClient)
  const { data, error } = await supabase
    .from('trades')
    .select('*')
    .eq('user_id', userId)
    .eq('import_source', identity.importSource)
    .eq('external_account_id', identity.externalAccountId)
    .eq('external_trade_key', identity.externalTradeKey)
    .maybeSingle()

  if (error) {
    throw error
  }

  if (!data) {
    return null
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function upsertJournalTrade(result: ReconstructionResult, supabaseClient?: SupabaseClient) {
  if (!result.draft) {
    throw new Error('Cannot upsert a reconstruction result without a draft trade.')
  }

  const supabase = getSupabaseClient(supabaseClient)
  const existingTrade = await findExistingImportedTrade(result.draft.userId, result.draft, supabaseClient)
  const importedAt = existingTrade?.imported_at ?? new Date().toISOString()
  const tradeInput = existingTrade
    ? mergeImportedFields(existingTrade, result.draft)
    : buildBaseTradeInput(result.draft)
  const payload = buildTradePayload(result.draft.userId, tradeInput, result.draft, importedAt)

  if (existingTrade) {
    const { data, error } = await supabase
      .from('trades')
      .update(payload)
      .eq('id', existingTrade.id)
      .eq('user_id', result.draft.userId)
      .select('*')
      .single()

    if (error) {
      throw error
    }

    return hydrateTrade(data as Record<string, unknown>)
  }

  const { data, error } = await supabase.from('trades').insert(payload).select('*').single()

  if (error && typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
    const conflictedTrade = await findExistingImportedTrade(result.draft.userId, result.draft, supabaseClient)

    if (!conflictedTrade) {
      throw error
    }

    const { data: updatedData, error: updateError } = await supabase
      .from('trades')
      .update(payload)
      .eq('id', conflictedTrade.id)
      .eq('user_id', result.draft.userId)
      .select('*')
      .single()

    if (updateError) {
      throw updateError
    }

    return hydrateTrade(updatedData as Record<string, unknown>)
  }

  if (error) {
    throw error
  }

  return hydrateTrade(data as Record<string, unknown>)
}