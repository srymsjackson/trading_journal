import { assessTradeDuplicate } from '../../../lib/importDuplicateMatching'
import type { TradeRecord } from '../../../types/trade'
import type { ImportPreviewTrade } from '../types/import'

export function applyDuplicateMatches(previewTrades: ImportPreviewTrade[], existingTrades: TradeRecord[]) {
  return previewTrades.map((trade) => {
    const duplicateAssessment = assessTradeDuplicate(trade.suggestedTrade, existingTrades)
    const duplicateMatch = duplicateAssessment.match
      ? {
          id: duplicateAssessment.match.id,
          kind: duplicateAssessment.kind ?? 'possible',
          reason: duplicateAssessment.reason ?? 'A matching trade already exists in the journal.',
          tradeDate: duplicateAssessment.match.trade_date,
          symbol: duplicateAssessment.match.symbol,
          side: duplicateAssessment.match.side,
          quantity: duplicateAssessment.match.quantity,
        }
      : null

    if (!duplicateMatch) {
      return trade
    }

    const isExactDuplicate = duplicateMatch.kind === 'exact'
    const warningMessage = duplicateMatch.reason

    return {
      ...trade,
      status: isExactDuplicate ? ('duplicate' as const) : trade.status,
      selected: isExactDuplicate ? false : trade.selected,
      duplicateMatch,
      warnings: trade.warnings.includes(warningMessage)
        ? trade.warnings
        : [...trade.warnings, warningMessage],
      suggestedTrade: {
        ...trade.suggestedTrade,
        trade_fingerprint: duplicateAssessment.fingerprint,
      },
    }
  })
}