import type { TradeInput, TradeRecord } from '../types/trade'
import { deriveTradeFields } from '../lib/tradeCalculations'
import { assessTradeDuplicate } from '../lib/importDuplicateMatching'
import { buildTradeFingerprint } from '../lib/tradeFingerprint'
import { requireSupabaseClient } from '../lib/supabase'
import { sanitizeTradeInput } from './analytics'

export interface ImportTradeBatchSummary {
  importedCount: number
  skippedCount: number
  duplicateCount: number
  failedCount: number
  failures: Array<{ fingerprint: string; message: string }>
}

function toAppError(error: unknown) {
  if (error instanceof Error) {
    return error
  }

  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    const message = error.message.includes('pnl_override_')
      ? 'Supabase schema is missing the new P&L override columns. Run the updated supabase/schema.sql script, then try saving again.'
      : error.message

    return new Error(message)
  }

  return new Error('Unexpected trade service error.')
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
    pnl_override_enabled: Boolean(row.pnl_override_enabled),
    pnl_override_gross: row.pnl_override_gross === null ? null : toNumber(row.pnl_override_gross),
    pnl_override_net: row.pnl_override_net === null ? null : toNumber(row.pnl_override_net),
    import_source: (row.import_source as string | null) ?? null,
    imported_at: (row.imported_at as string | null) ?? null,
    trade_fingerprint: (row.trade_fingerprint as string | null) ?? null,
    import_warnings: (row.import_warnings as string[] | null) ?? [],
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }
}

function buildTradePayload(input: TradeInput) {
  const sanitized = sanitizeTradeInput(input)
  const derived = deriveTradeFields(sanitized)
  const tradeFingerprint = buildTradeFingerprint(sanitized)

  return {
    ...sanitized,
    ...derived,
    trade_fingerprint: tradeFingerprint,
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
    throw toAppError(error)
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
    throw toAppError(error)
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function createTrade(userId: string, input: TradeInput) {
  const supabase = requireSupabaseClient()

  const { data, error } = await supabase
    .from('trades')
    .insert({
      user_id: userId,
      ...buildTradePayload(input),
    })
    .select('*')
    .single()

  if (error) {
    throw toAppError(error)
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function updateTrade(id: string, userId: string, input: TradeInput) {
  const supabase = requireSupabaseClient()

  const { data, error } = await supabase
    .from('trades')
    .update(buildTradePayload(input))
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single()

  if (error) {
    throw toAppError(error)
  }

  return hydrateTrade(data as Record<string, unknown>)
}

export async function deleteTrade(id: string, userId: string) {
  const supabase = requireSupabaseClient()
  const { error } = await supabase.from('trades').delete().eq('id', id).eq('user_id', userId)

  if (error) {
    throw toAppError(error)
  }
}

export async function deleteAllTrades(userId: string) {
  const supabase = requireSupabaseClient()
  const { error } = await supabase.from('trades').delete().eq('user_id', userId)

  if (error) {
    throw toAppError(error)
  }
}

export async function importTradeBatch(userId: string, inputs: TradeInput[]): Promise<ImportTradeBatchSummary> {
  const supabase = requireSupabaseClient()
  const existingTrades = await listTrades(userId)
  const summary: ImportTradeBatchSummary = {
    importedCount: 0,
    skippedCount: 0,
    duplicateCount: 0,
    failedCount: 0,
    failures: [],
  }

  for (const input of inputs) {
    let fingerprint = 'unavailable'

    try {
      const payload = buildTradePayload(input)
      fingerprint = payload.trade_fingerprint ?? 'unavailable'
      const duplicateAssessment = assessTradeDuplicate(payload, existingTrades)

      if (duplicateAssessment.kind === 'exact') {
        summary.skippedCount += 1
        summary.duplicateCount += 1
        continue
      }

      const { error } = await supabase.from('trades').insert({
        user_id: userId,
        ...payload,
      })

      if (error) {
        throw toAppError(error)
      }

      existingTrades.unshift(
        hydrateTrade({
          id: `imported-${summary.importedCount + 1}`,
          user_id: userId,
          ...payload,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }),
      )
      summary.importedCount += 1
    } catch (error) {
      summary.failedCount += 1
      summary.failures.push({
        fingerprint,
        message: error instanceof Error ? error.message : 'Unable to import trade.',
      })
    }
  }

  return summary
}