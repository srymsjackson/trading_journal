import { describe, expect, it } from 'vitest'
import { defaultTradeInput } from '../../constants/trading'
import { genericOrderHistoryFixture, tradeLevelFixture } from './fixtures/genericOrderHistory.fixture'
import { mapCandidatesToPreviewTrades } from './mappers/toImportPreviewTrades'
import { parseGenericOrderHistoryCsv } from './parsers/genericOrderHistoryParser'
import { reconstructTrades } from './reconstruction/reconstructTrades'
import { applyDuplicateMatches } from './utils/duplicateDetection'

describe('trade import pipeline', () => {
  it('parses and classifies mixed broker rows', () => {
    const parsed = parseGenericOrderHistoryCsv(genericOrderHistoryFixture, 'fixture.csv')

    expect(parsed.fileIssues).toHaveLength(0)
    expect(parsed.summary.totalRows).toBe(9)
    expect(parsed.summary.categories.deposit).toBe(1)
    expect(parsed.summary.categories['take-profit-order']).toBe(1)
    expect(parsed.summary.categories['stop-order']).toBe(1)
  })

  it('reconstructs long and short completed trades while ignoring balance rows', () => {
    const parsed = parseGenericOrderHistoryCsv(genericOrderHistoryFixture, 'fixture.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(reconstruction.trades).toHaveLength(3)
    expect(reconstruction.issues.filter((issue) => issue.severity !== 'info')).toHaveLength(0)

    const longTrade = reconstruction.trades.find((trade) => trade.symbol === 'MES' && trade.side === 'long')
    const shortTrade = reconstruction.trades.find((trade) => trade.symbol === 'MNQ')

    expect(longTrade).toBeDefined()
    expect(shortTrade).toBeDefined()

    if (!longTrade || !shortTrade) {
      throw new Error('Expected reconstructed MES long and MNQ short trades to exist.')
    }

    expect(longTrade.side).toBe('long')
    expect(longTrade.symbol).toBe('MES')
    expect(shortTrade.side).toBe('short')
    expect(shortTrade.symbol).toBe('MNQ')
    expect(shortTrade.warnings).toContain('Position scaled out across multiple fills.')
  })

  it('flags duplicate preview trades against existing journal rows', () => {
    const parsed = parseGenericOrderHistoryCsv(genericOrderHistoryFixture, 'fixture.csv')
    const reconstruction = reconstructTrades(parsed.rows)
    const previews = mapCandidatesToPreviewTrades(reconstruction.trades)
    const duplicate = previews.find((preview) => preview.lifecycle === 'complete' && preview.symbol === 'MES' && preview.entryPrice === 5128)! 
    const matched = applyDuplicateMatches(previews, [
      {
        ...defaultTradeInput,
        id: 'existing-trade',
        user_id: 'user-1',
        symbol: duplicate.symbol,
        trade_date: duplicate.tradeDate,
        side: duplicate.side,
        entry_price: duplicate.entryPrice,
        exit_price: duplicate.exitPrice ?? duplicate.entryPrice,
        quantity: duplicate.quantity,
        fees: duplicate.fees,
        gross_pnl: duplicate.grossPnl ?? 0,
        net_pnl: duplicate.netPnl ?? 0,
        risk_reward_ratio: null,
        result: (duplicate.netPnl ?? 0) > 0 ? 'win' : (duplicate.netPnl ?? 0) < 0 ? 'loss' : 'breakeven',
        created_at: '2026-03-12T15:00:00.000Z',
        updated_at: '2026-03-12T15:00:00.000Z',
        trade_fingerprint: duplicate.duplicateFingerprint,
        import_source: 'generic-order-history-v1',
        imported_at: '2026-03-12T15:00:00.000Z',
        import_warnings: [],
      },
    ])

    const matchedDuplicate = matched.find((preview) => preview.id === duplicate.id)
    expect(matchedDuplicate?.status).toBe('duplicate')
    expect(matchedDuplicate?.selected).toBe(false)
  })

  it('converts trade-level csv rows into synthetic fills automatically', () => {
    const parsed = parseGenericOrderHistoryCsv(tradeLevelFixture, 'trade-level.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(parsed.summary.tradeLevelRowsConverted).toBe(2)
    expect(reconstruction.summary.completeTrades).toBe(2)
    expect(reconstruction.trades.every((trade) => trade.lifecycle === 'complete')).toBe(true)
  })
})