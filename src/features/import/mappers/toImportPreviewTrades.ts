import { defaultTradeInput } from '../../../constants/trading'
import { calculateTradeBreakdown } from '../../../lib/tradeCalculations'
import { buildTradeFingerprint } from '../../../lib/tradeFingerprint'
import type { ImportPreviewTrade, ReconstructedTradeCandidate } from '../types/import'

export function mapCandidatesToPreviewTrades(candidates: ReconstructedTradeCandidate[]): ImportPreviewTrade[] {
  return candidates.map((candidate) => {
    const isOpenTrade = candidate.lifecycle === 'open'
    const suggestedTrade = {
      ...defaultTradeInput,
      trade_date: candidate.tradeDate,
      symbol: candidate.symbol,
      side: candidate.side,
      entry_price: Number(candidate.entryPrice.toFixed(4)),
      exit_price: Number((candidate.exitPrice ?? candidate.entryPrice).toFixed(4)),
      quantity: Number(candidate.quantity.toFixed(4)),
      fees: Number(candidate.fees.toFixed(2)),
      account_label: candidate.accountLabel,
      confidence_rating: 5,
      import_source: candidate.source,
      imported_at: null,
      trade_fingerprint: null,
      import_warnings: [...candidate.warnings],
    }
    const breakdown = isOpenTrade ? null : calculateTradeBreakdown(suggestedTrade)
    const warnings = [
      ...candidate.warnings,
      ...(breakdown?.validations.map((validation) => validation.message) ?? []),
    ]
    const hasCalculationErrors = (breakdown?.validations.length ?? 0) > 0
    const duplicateFingerprint = buildTradeFingerprint(suggestedTrade)
    const status = isOpenTrade ? 'open' : hasCalculationErrors ? 'invalid' : warnings.length > 0 ? 'warning' : 'ready'

    return {
      id: candidate.id,
      source: candidate.source,
      lifecycle: candidate.lifecycle,
      status,
      selected: !isOpenTrade && !hasCalculationErrors && candidate.confidence !== 'low',
      confidence: candidate.confidence,
      tradeDate: candidate.tradeDate,
      openedAt: candidate.openedAt,
      closedAt: candidate.closedAt,
      symbol: candidate.symbol,
      accountLabel: candidate.accountLabel,
      side: candidate.side,
      entryPrice: suggestedTrade.entry_price,
      exitPrice: candidate.exitPrice === null ? null : suggestedTrade.exit_price,
      quantity: suggestedTrade.quantity,
      fees: suggestedTrade.fees,
      grossPnl: isOpenTrade || hasCalculationErrors ? null : breakdown?.grossPnl ?? null,
      netPnl: isOpenTrade || hasCalculationErrors ? null : breakdown?.netPnl ?? null,
      rowNumbers: candidate.rowNumbers,
      rowCount: candidate.rowCount,
      warnings,
      explanations: candidate.explanations,
      sourceRows: candidate.sourceRows,
      duplicateFingerprint,
      duplicateMatch: null,
      suggestedTrade: {
        ...suggestedTrade,
        trade_fingerprint: duplicateFingerprint,
      },
    }
  })
}