import { getTradeInstrument, normalizeInstrumentSymbol } from './instruments'
import { buildTradeFingerprint, getTradeFingerprint } from './tradeFingerprint'
import type { TradeInput, TradeRecord } from '../types/trade'

export interface DuplicateAssessment {
  fingerprint: string
  kind: 'exact' | 'possible' | null
  reason: string | null
  match: TradeRecord | null
}

type DuplicateComparable = Pick<TradeInput, 'trade_date' | 'symbol' | 'side' | 'entry_price' | 'exit_price' | 'quantity' | 'account_label'>

function normalizeAccountLabel(value: string | null) {
  return value?.trim().toLowerCase() ?? ''
}

function isImportedTrade(trade: TradeRecord) {
  return Boolean(trade.import_source || trade.imported_at)
}

function getPriceTolerance(symbol: string) {
  const instrument = getTradeInstrument(symbol).instrument

  if (!instrument) {
    return 0.0001
  }

  return instrument.marketType === 'forex' ? instrument.pipSize : instrument.tickSize
}

function getQuantityTolerance(symbol: string) {
  const instrument = getTradeInstrument(symbol).instrument

  if (!instrument) {
    return 0.0001
  }

  return instrument.quantityMode === 'decimal-lots' ? 0.01 : 0.0001
}

function isWithinTolerance(left: number, right: number, tolerance: number) {
  return Math.abs(left - right) <= tolerance
}

function isPotentialMatch(input: DuplicateComparable, trade: TradeRecord) {
  const normalizedSymbol = normalizeInstrumentSymbol(input.symbol)
  const tradeSymbol = normalizeInstrumentSymbol(trade.symbol)

  if (input.trade_date !== trade.trade_date) {
    return false
  }

  if (normalizedSymbol !== tradeSymbol || input.side !== trade.side) {
    return false
  }

  if (normalizeAccountLabel(input.account_label) !== normalizeAccountLabel(trade.account_label)) {
    return false
  }

  const priceTolerance = getPriceTolerance(normalizedSymbol)
  const quantityTolerance = getQuantityTolerance(normalizedSymbol)

  return (
    isWithinTolerance(input.entry_price, trade.entry_price, priceTolerance) &&
    isWithinTolerance(input.exit_price, trade.exit_price, priceTolerance) &&
    isWithinTolerance(input.quantity, trade.quantity, quantityTolerance)
  )
}

export function assessTradeDuplicate(input: DuplicateComparable, existingTrades: TradeRecord[]): DuplicateAssessment {
  const fingerprint = buildTradeFingerprint(input)
  const exactMatch = existingTrades.find((trade) => getTradeFingerprint(trade) === fingerprint)

  if (exactMatch && isImportedTrade(exactMatch)) {
    return {
      fingerprint,
      kind: 'exact',
      reason: 'This exact fingerprint already exists from a prior import.',
      match: exactMatch,
    }
  }

  if (exactMatch) {
    return {
      fingerprint,
      kind: 'possible',
      reason: 'A manual journal trade has the same economic shape. Verify before importing a duplicate.',
      match: exactMatch,
    }
  }

  const possibleMatch = existingTrades.find((trade) => isPotentialMatch(input, trade))

  if (possibleMatch) {
    return {
      fingerprint,
      kind: 'possible',
      reason: 'A near-match exists after symbol normalization and price tolerance checks.',
      match: possibleMatch,
    }
  }

  return {
    fingerprint,
    kind: null,
    reason: null,
    match: null,
  }
}