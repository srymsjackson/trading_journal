import { normalizeInstrumentSymbol } from './instruments'
import type { TradeInput, TradeRecord } from '../types/trade'

type FingerprintSource = Pick<TradeInput, 'trade_date' | 'symbol' | 'side' | 'entry_price' | 'exit_price' | 'quantity' | 'account_label'>

function normalizeNumber(value: number) {
  return Number.isFinite(value) ? value.toFixed(4) : '0.0000'
}

function normalizeAccountLabel(accountLabel: string | null) {
  return accountLabel?.trim().toLowerCase() ?? ''
}

export function buildTradeFingerprint(trade: FingerprintSource) {
  return [
    trade.trade_date,
    normalizeInstrumentSymbol(trade.symbol),
    trade.side,
    normalizeNumber(trade.entry_price),
    normalizeNumber(trade.exit_price),
    normalizeNumber(trade.quantity),
    normalizeAccountLabel(trade.account_label),
  ].join('|')
}

export function getTradeFingerprint(trade: Pick<TradeRecord, 'trade_fingerprint'> & FingerprintSource) {
  return trade.trade_fingerprint ?? buildTradeFingerprint(trade)
}