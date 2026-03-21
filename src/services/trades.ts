import type { TradeInput, TradeRecord } from '../types/trade'
import { requireSupabaseClient } from '../lib/supabase'
import { deriveTradeFields, sanitizeTradeInput } from './analytics'

function toNumber(value: unknown) {
  if (typeof value === 'number') {
    return value
  }

  if (typeof value === 'string' && value.length > 0) {
    return Number(value)
  }

  return 0
}

function hydrateTrade(row: Record<string, unknown>): TradeRecord {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    trade_date: String(row.trade_date),
    symbol: String(row.symbol),
    side: row.side as TradeRecord['side'],
    entry_price: toNumber(row.entry_price),
    exit_price: toNumber(row.exit_price),
    quantity: toNumber(row.quantity),
    stop_loss: row.stop_loss === null ? null : toNumber(row.stop_loss),
    take_profit: row.take_profit === null ? null : toNumber(row.take_profit),
    fees: toNumber(row.fees),
    timeframe: String(row.timeframe),
    setup_type: String(row.setup_type),
    confidence_rating: toNumber(row.confidence_rating),
    mistake_flag: Boolean(row.mistake_flag),
    mistake_type: (row.mistake_type as string | null) ?? null,
    followed_plan: Boolean(row.followed_plan),
    trade_notes: (row.trade_notes as string | null) ?? null,
    mistake_notes: (row.mistake_notes as string | null) ?? null,
    gross_pnl: toNumber(row.gross_pnl),
    net_pnl: toNumber(row.net_pnl),
    risk_reward_ratio: row.risk_reward_ratio === null ? null : toNumber(row.risk_reward_ratio),
    result: row.result as TradeRecord['result'],
    tags: (row.tags as string[] | null) ?? [],
    screenshot_urls: (row.screenshot_urls as string[] | null) ?? [],
    account_label: (row.account_label as string | null) ?? null,
    market_condition: (row.market_condition as string | null) ?? null,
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
  const sanitized = sanitizeTradeInput(input)
  const derived = deriveTradeFields(sanitized)

  const { data, error } = await supabase
    .from('trades')
    .insert({
      user_id: userId,
      ...sanitized,
      ...derived,
    })
    .select('*')
    .single()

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