import type { TradeInput, TradeRecord } from '../types/trade'
import { requireSupabaseClient } from '../lib/supabase'
import { deriveTradeFields, sanitizeTradeInput } from './analytics'

const legacyOptionalColumns = [
  'trade_time',
  'mistake_tags',
  'risk_amount',
  'r_multiple',
  'screenshot_url',
  'gross_pnl_override',
  'net_pnl_override',
] as const

function toNumber(value: unknown) {
  if (value === null || value === undefined) {
    return 0
  }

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
    const parsed = Number(value)
    return Number.isNaN(parsed) ? null : parsed
  }

  return null
}

function normalizeTime(value: unknown) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null
  }

  return value.slice(0, 5)
}

function toStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return []
  }

  return value.map((item) => String(item)).filter(Boolean)
}

function buildTradePayload(userId: string, input: TradeInput) {
  const sanitized = sanitizeTradeInput(input)
  const derived = deriveTradeFields(sanitized)

  return {
    user_id: userId,
    ...sanitized,
    ...derived,
  }
}

function buildLegacyTradePayload(userId: string, input: TradeInput) {
  const payload = buildTradePayload(userId, input)

  for (const column of legacyOptionalColumns) {
    delete payload[column]
  }

  return payload
}

function isMissingColumnError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return false
  }

  const message = 'message' in error && typeof error.message === 'string' ? error.message : ''
  const details = 'details' in error && typeof error.details === 'string' ? error.details : ''
  const hint = 'hint' in error && typeof error.hint === 'string' ? error.hint : ''
  const combined = `${message} ${details} ${hint}`.toLowerCase()

  return (
    combined.includes('schema cache') ||
    combined.includes("could not find the '") ||
    combined.includes('column')
  )
}

function hydrateTrade(row: Record<string, unknown>): TradeRecord {
  const screenshotUrls = toStringArray(row.screenshot_urls)
  const screenshotUrl =
    (typeof row.screenshot_url === 'string' && row.screenshot_url) || screenshotUrls[0] || null
  const mistakeTags = toStringArray(row.mistake_tags)
  const mistakeType = (row.mistake_type as string | null) ?? null

  return {
    id: String(row.id),
    user_id: String(row.user_id),
    trade_date: String(row.trade_date),
    trade_time: normalizeTime(row.trade_time),
    symbol: String(row.symbol),
    side: row.side as TradeRecord['side'],
    entry_price: toNumber(row.entry_price),
    exit_price: toNumber(row.exit_price),
    quantity: toNumber(row.quantity),
    stop_loss: row.stop_loss === null ? null : toNumber(row.stop_loss),
    take_profit: row.take_profit === null ? null : toNumber(row.take_profit),
    fees: toNumber(row.fees),
    gross_pnl_override: toNullableNumber(row.gross_pnl_override),
    net_pnl_override: toNullableNumber(row.net_pnl_override),
    timeframe: String(row.timeframe),
    setup_type: String(row.setup_type),
    confidence_rating: toNumber(row.confidence_rating),
    mistake_flag: Boolean(row.mistake_flag),
    mistake_type: mistakeType,
    mistake_tags: mistakeTags.length > 0 ? mistakeTags : mistakeType ? [mistakeType] : [],
    followed_plan: Boolean(row.followed_plan),
    trade_notes: (row.trade_notes as string | null) ?? null,
    mistake_notes: (row.mistake_notes as string | null) ?? null,
    gross_pnl: toNumber(row.gross_pnl),
    net_pnl: toNumber(row.net_pnl),
    risk_amount: toNullableNumber(row.risk_amount),
    r_multiple: toNullableNumber(row.r_multiple),
    risk_reward_ratio: row.risk_reward_ratio === null ? null : toNumber(row.risk_reward_ratio),
    result: row.result as TradeRecord['result'],
    tags: toStringArray(row.tags),
    screenshot_url: screenshotUrl,
    screenshot_urls: screenshotUrl ? [screenshotUrl] : screenshotUrls,
    account_label: (row.account_label as string | null) ?? null,
    market_condition: (row.market_condition as string | null) ?? null,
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

export async function listTrades(userId: string) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('trades')
    .select('*')
    .eq('user_id', userId)
    .order('trade_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return (data ?? []).map((row) => hydrateTrade(row as Record<string, unknown>))
}

export async function getTradeById(id: string, userId: string) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('trades')
    .select('*')
    .eq('id', id)
    .eq('user_id', userId)
    .single()

  if (error) {
    throw error
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function createTrade(userId: string, input: TradeInput) {
  const supabase = requireSupabaseClient()
  const payload = buildTradePayload(userId, input)

  let { data, error } = await supabase.from('trades').insert(payload).select('*').single()

  if (error && isMissingColumnError(error)) {
    const fallback = await supabase
      .from('trades')
      .insert(buildLegacyTradePayload(userId, input))
      .select('*')
      .single()

    data = fallback.data
    error = fallback.error
  }

  if (error) {
    throw error
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function updateTrade(id: string, userId: string, input: TradeInput) {
  const supabase = requireSupabaseClient()
  const payload = buildTradePayload(userId, input)

  let { data, error } = await supabase
    .from('trades')
    .update(payload)
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single()

  if (error && isMissingColumnError(error)) {
    const fallback = await supabase
      .from('trades')
      .update(buildLegacyTradePayload(userId, input))
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single()

    data = fallback.data
    error = fallback.error
  }

  if (error) {
    throw error
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function deleteTrade(id: string, userId: string) {
  const supabase = requireSupabaseClient()
  const { error } = await supabase.from('trades').delete().eq('id', id).eq('user_id', userId)

  if (error) {
    throw error
  }
}

export async function deleteAllTrades(userId: string) {
  const supabase = requireSupabaseClient()
  const { error } = await supabase.from('trades').delete().eq('user_id', userId)

  if (error) {
    throw error
  }
}