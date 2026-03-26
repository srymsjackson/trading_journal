import { createDefaultTradeInput } from '../constants/trading'
import type { TradeInput, TradeRecord, TradeResult, TradeSide } from '../types/trade'

export function safeNumber(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 0
  }

  return value
}

export function round(value: number, digits = 2) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function normalizeTime(value: string | null | undefined) {
  const normalized = value?.trim()
  return normalized ? normalized.slice(0, 5) : null
}

function normalizeUrl(value: string | null | undefined) {
  const normalized = value?.trim()
  return normalized ? normalized : null
}

function normalizeNullableNumber(value: number | null | undefined) {
  return typeof value === 'number' && !Number.isNaN(value) ? value : null
}

export function parseTagInput(value: string) {
  return Array.from(
    new Set(
      value
        .split(',')
        .map((segment) => segment.trim())
        .filter(Boolean),
    ),
  )
}

export function getResultFromNetPnl(netPnl: number): TradeResult {
  if (netPnl > 0) {
    return 'win'
  }
  if (netPnl < 0) {
    return 'loss'
  }
  return 'breakeven'
}

function getRiskPerUnit(input: TradeInput) {
  if (input.stop_loss === null) {
    return null
  }

  const riskPerUnit =
    input.side === 'long'
      ? input.entry_price - input.stop_loss
      : input.stop_loss - input.entry_price

  if (riskPerUnit <= 0) {
    return null
  }

  return riskPerUnit
}

function getRewardPerUnit(input: TradeInput) {
  if (input.take_profit === null) {
    return null
  }

  const rewardPerUnit =
    input.side === 'long'
      ? input.take_profit - input.entry_price
      : input.entry_price - input.take_profit

  if (rewardPerUnit <= 0) {
    return null
  }

  return rewardPerUnit
}

export function getRiskRewardRatio(input: TradeInput) {
  const riskPerUnit = getRiskPerUnit(input)
  const rewardPerUnit = getRewardPerUnit(input)

  if (riskPerUnit === null || rewardPerUnit === null) {
    return null
  }

  return round(rewardPerUnit / riskPerUnit, 2)
}

export function getGrossPnl(input: TradeInput) {
  const priceDifference =
    input.side === 'long'
      ? input.exit_price - input.entry_price
      : input.entry_price - input.exit_price

  return round(priceDifference * input.quantity, 2)
}

export function getRiskAmount(input: TradeInput) {
  const riskPerUnit = getRiskPerUnit(input)

  if (riskPerUnit === null) {
    return null
  }

  return round(riskPerUnit * input.quantity, 2)
}

export function deriveTradeFields(input: TradeInput) {
  const calculatedGrossPnl = getGrossPnl(input)
  const grossPnl = round(normalizeNullableNumber(input.gross_pnl_override) ?? calculatedGrossPnl)
  const netPnl = round(
    normalizeNullableNumber(input.net_pnl_override) ?? grossPnl - input.fees,
  )
  const riskAmount = getRiskAmount(input)
  const rMultiple = riskAmount && riskAmount > 0 ? round(netPnl / riskAmount, 2) : null
  const result = getResultFromNetPnl(netPnl)
  const riskRewardRatio = getRiskRewardRatio(input)

  return {
    gross_pnl: grossPnl,
    net_pnl: netPnl,
    risk_amount: riskAmount,
    r_multiple: rMultiple,
    result,
    risk_reward_ratio: riskRewardRatio,
  }
}

function validateDirectionalLevel(side: TradeSide, label: string, level: number | null, entryPrice: number) {
  if (level === null) {
    return null
  }

  if (side === 'long' && label === 'Stop loss' && level >= entryPrice) {
    return 'For long trades, stop loss must be below the entry price.'
  }

  if (side === 'long' && label === 'Take profit' && level <= entryPrice) {
    return 'For long trades, take profit must be above the entry price.'
  }

  if (side === 'short' && label === 'Stop loss' && level <= entryPrice) {
    return 'For short trades, stop loss must be above the entry price.'
  }

  if (side === 'short' && label === 'Take profit' && level >= entryPrice) {
    return 'For short trades, take profit must be below the entry price.'
  }

  return null
}

export function validateTradeInput(input: TradeInput) {
  if (!input.trade_date) {
    return 'Trade date is required.'
  }

  if (!input.symbol.trim()) {
    return 'Symbol is required.'
  }

  if (!input.setup_type.trim()) {
    return 'Setup type is required.'
  }

  if (!input.timeframe.trim()) {
    return 'Timeframe is required.'
  }

  if (input.entry_price <= 0 || input.exit_price <= 0 || input.quantity <= 0) {
    return 'Entry, exit, and quantity must be greater than zero.'
  }

  if (input.fees < 0) {
    return 'Fees cannot be negative.'
  }

  if (input.gross_pnl_override !== null && Number.isNaN(input.gross_pnl_override)) {
    return 'Gross PnL override must be a valid number.'
  }

  if (input.net_pnl_override !== null && Number.isNaN(input.net_pnl_override)) {
    return 'Net PnL override must be a valid number.'
  }

  if (input.confidence_rating < 1 || input.confidence_rating > 10) {
    return 'Confidence rating must be between 1 and 10.'
  }

  const stopLossError = validateDirectionalLevel(
    input.side,
    'Stop loss',
    input.stop_loss,
    input.entry_price,
  )
  if (stopLossError) {
    return stopLossError
  }

  const takeProfitError = validateDirectionalLevel(
    input.side,
    'Take profit',
    input.take_profit,
    input.entry_price,
  )
  if (takeProfitError) {
    return takeProfitError
  }

  if (input.mistake_flag && input.mistake_tags.length === 0 && !input.mistake_type?.trim()) {
    return 'Add at least one mistake tag when the trade is marked as a mistake.'
  }

  return null
}

export function sanitizeTradeInput(input: TradeInput): TradeInput {
  const primaryMistakeType = input.mistake_tags[0] ?? input.mistake_type?.trim() ?? null
  const screenshotUrl = normalizeUrl(input.screenshot_url)
  const normalizedTags = Array.from(new Set(input.tags.map((tag) => tag.trim()).filter(Boolean)))
  const normalizedMistakeTags = input.mistake_flag
    ? Array.from(
        new Set(
          input.mistake_tags
            .map((tag) => tag.trim())
            .filter(Boolean)
            .concat(primaryMistakeType ? [primaryMistakeType] : []),
        ),
      )
    : []

  return {
    ...input,
    trade_time: normalizeTime(input.trade_time),
    symbol: input.symbol.trim().toUpperCase(),
    timeframe: input.timeframe.trim(),
    setup_type: input.setup_type.trim(),
    gross_pnl_override: normalizeNullableNumber(input.gross_pnl_override),
    net_pnl_override: normalizeNullableNumber(input.net_pnl_override),
    mistake_flag: input.mistake_flag,
    mistake_type: input.mistake_flag ? primaryMistakeType : null,
    mistake_tags: normalizedMistakeTags,
    trade_notes: input.trade_notes?.trim() || null,
    mistake_notes: input.mistake_flag ? input.mistake_notes?.trim() || null : null,
    account_label: input.account_label?.trim() || null,
    market_condition: input.market_condition?.trim() || null,
    tags: normalizedTags,
    screenshot_url: screenshotUrl,
    screenshot_urls: screenshotUrl ? [screenshotUrl] : [],
  }
}

export function tradeRecordToInput(record: TradeRecord): TradeInput {
  return {
    trade_date: record.trade_date,
    trade_time: record.trade_time,
    symbol: record.symbol,
    side: record.side,
    entry_price: record.entry_price,
    exit_price: record.exit_price,
    quantity: record.quantity,
    stop_loss: record.stop_loss,
    take_profit: record.take_profit,
    fees: record.fees,
    gross_pnl_override: record.gross_pnl_override,
    net_pnl_override: record.net_pnl_override,
    timeframe: record.timeframe,
    setup_type: record.setup_type,
    confidence_rating: record.confidence_rating,
    mistake_flag: record.mistake_flag,
    mistake_type: record.mistake_type,
    mistake_tags: record.mistake_tags,
    followed_plan: record.followed_plan,
    trade_notes: record.trade_notes,
    mistake_notes: record.mistake_notes,
    tags: record.tags,
    screenshot_url: record.screenshot_url,
    screenshot_urls: record.screenshot_urls,
    account_label: record.account_label,
    market_condition: record.market_condition,
  }
}

export function buildPreviewTrade(input: TradeInput): TradeRecord {
  const sanitized = sanitizeTradeInput(input)
  const derived = deriveTradeFields(sanitized)

  return {
    id: 'preview',
    user_id: 'preview',
    ...createDefaultTradeInput(),
    ...sanitized,
    ...derived,
    import_source: null,
    import_status: null,
    external_trade_key: null,
    external_account_id: null,
    imported_at: null,
    last_synced_at: null,
    is_auto_imported: false,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}
