import { describe, expect, it, vi } from 'vitest'
import { defaultTradeInput } from '../../constants/trading'
import { assessTradeDuplicate } from '../../lib/importDuplicateMatching'
import { normalizeInstrumentSymbol } from '../../lib/instruments'
import {
  csvVariationFixture,
  genericOrderHistoryFixture,
  interleavedSymbolsFixture,
  noisyOrderFixture,
  openLeftoverFixture,
  repeatedScalpFixture,
  scaleAndReversalFixture,
  tradeLevelFixture,
} from './fixtures/genericOrderHistory.fixture'
import { mapCandidatesToPreviewTrades } from './mappers/toImportPreviewTrades'
import { parseGenericOrderHistoryCsv } from './parsers/genericOrderHistoryParser'
import { reconstructTrades } from './reconstruction/reconstructTrades'

describe('import pipeline audit coverage', () => {
  it('handles CSV variation conservatively and flags dangerous rows', () => {
    const parsed = parseGenericOrderHistoryCsv(csvVariationFixture, 'variation.csv')

    expect(parsed.summary.totalRows).toBe(7)
    expect(parsed.summary.duplicateRowsInFile).toBe(1)
    expect(parsed.summary.rowsWithIssues).toBeGreaterThanOrEqual(4)
    expect(parsed.rows.some((row) => row.issues.some((issue) => issue.code === 'status_assumed_filled'))).toBe(false)
    expect(parsed.rows.some((row) => row.issues.some((issue) => issue.code === 'inactive_order_ignored'))).toBe(true)
    expect(parsed.rows.some((row) => row.issues.some((issue) => issue.code === 'duplicate_row_in_file'))).toBe(true)
    expect(parsed.rows.some((row) => row.issues.some((issue) => issue.code === 'invalid_price'))).toBe(true)
  })

  it('ignores pending orders and surfaces unmapped fee rows', () => {
    const parsed = parseGenericOrderHistoryCsv(noisyOrderFixture, 'noisy.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(reconstruction.trades).toHaveLength(1)
    expect(reconstruction.issues.some((issue) => issue.code === 'unmapped_fee_row')).toBe(true)
  })

  it('explains scale-in, partial exits, and reversal splits with lowered confidence', () => {
    const parsed = parseGenericOrderHistoryCsv(scaleAndReversalFixture, 'scale-reversal.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(reconstruction.trades).toHaveLength(2)
    expect(reconstruction.trades[0]?.warnings).toContain('Position scaled in across multiple fills.')
    expect(reconstruction.trades[0]?.warnings).toContain('Position scaled out across multiple fills.')
    expect(reconstruction.trades.some((trade) => trade.warnings.includes('Position reversal was split into a new trade.'))).toBe(true)
    expect(reconstruction.trades.some((trade) => trade.confidence === 'low')).toBe(true)
    expect(reconstruction.trades[0]?.sourceRows.length).toBeGreaterThanOrEqual(3)
  })

  it('reconstructs interleaved symbols independently', () => {
    const parsed = parseGenericOrderHistoryCsv(interleavedSymbolsFixture, 'interleaved.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(reconstruction.trades).toHaveLength(2)
    expect(reconstruction.trades.map((trade) => trade.symbol).sort()).toEqual(['MCL', 'MES'])
  })

  it('surfaces leftover open positions instead of inventing a closure', () => {
    const parsed = parseGenericOrderHistoryCsv(openLeftoverFixture, 'open-leftover.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(reconstruction.trades).toHaveLength(1)
    expect(reconstruction.trades[0]?.lifecycle).toBe('open')
    expect(reconstruction.trades[0]?.exitPrice).toBeNull()
    expect(reconstruction.issues.some((issue) => issue.code === 'open_position_remaining')).toBe(true)
  })

  it('does not collapse repeated same-price scalps inside one file', () => {
    const parsed = parseGenericOrderHistoryCsv(repeatedScalpFixture, 'repeated-scalp.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(reconstruction.trades).toHaveLength(2)
  })

  it('labels exact imported matches as duplicates but only warns on manual near-matches', () => {
    const parsed = parseGenericOrderHistoryCsv(genericOrderHistoryFixture, 'fixture.csv')
    const reconstruction = reconstructTrades(parsed.rows)
    const preview = mapCandidatesToPreviewTrades(reconstruction.trades)
    const candidate = preview[2]

    const exactImported = assessTradeDuplicate(candidate.suggestedTrade, [
      {
        ...defaultTradeInput,
        id: 'imported-existing',
        user_id: 'user-1',
        symbol: candidate.symbol,
        trade_date: candidate.tradeDate,
        side: candidate.side,
        entry_price: candidate.entryPrice,
        exit_price: candidate.exitPrice ?? candidate.entryPrice,
        quantity: candidate.quantity,
        fees: candidate.fees,
        gross_pnl: candidate.grossPnl ?? 0,
        net_pnl: candidate.netPnl ?? 0,
        risk_reward_ratio: null,
        result: 'win',
        created_at: '2026-03-12T15:00:00.000Z',
        updated_at: '2026-03-12T15:00:00.000Z',
        trade_fingerprint: candidate.duplicateFingerprint,
        import_source: 'generic-order-history-v1',
        imported_at: '2026-03-12T15:00:00.000Z',
        import_warnings: [],
      },
    ])

    const possibleManual = assessTradeDuplicate(candidate.suggestedTrade, [
      {
        ...defaultTradeInput,
        id: 'manual-existing',
        user_id: 'user-1',
        symbol: candidate.symbol,
        trade_date: candidate.tradeDate,
        side: candidate.side,
        entry_price: candidate.entryPrice + 0.00001,
        exit_price: candidate.exitPrice ?? candidate.entryPrice,
        quantity: candidate.quantity,
        fees: candidate.fees,
        gross_pnl: candidate.grossPnl ?? 0,
        net_pnl: candidate.netPnl ?? 0,
        risk_reward_ratio: null,
        result: 'win',
        created_at: '2026-03-12T15:00:00.000Z',
        updated_at: '2026-03-12T15:00:00.000Z',
        trade_fingerprint: null,
        import_source: null,
        imported_at: null,
        import_warnings: [],
        account_label: candidate.suggestedTrade.account_label,
      },
    ])

    expect(exactImported.kind).toBe('exact')
    expect(possibleManual.kind).toBe('possible')
  })

  it('normalizes only supported aliases and contract patterns safely', () => {
    expect(normalizeInstrumentSymbol('mes')).toBe('MES')
    expect(normalizeInstrumentSymbol('MES1!')).toBe('MES')
    expect(normalizeInstrumentSymbol('MESZ2026')).toBe('MES')
    expect(normalizeInstrumentSymbol('EURUSD.P')).toBe('EURUSD')
    expect(normalizeInstrumentSymbol('CL1!')).toBe('CL')
    expect(normalizeInstrumentSymbol('TVC:GOLD')).toBe('TVCGOLD')
    expect(normalizeInstrumentSymbol('XAUUSD')).toBe('XAUUSD')
  })

  it('expands trade-level rows and reconstructs them without manual preprocessing', () => {
    const parsed = parseGenericOrderHistoryCsv(tradeLevelFixture, 'trade-level.csv')
    const reconstruction = reconstructTrades(parsed.rows)

    expect(parsed.fileIssues.some((issue) => issue.code === 'trade_level_rows_converted')).toBe(true)
    expect(parsed.fileIssues.some((issue) => issue.code === 'status_column_missing_assumed_filled')).toBe(true)
    expect(reconstruction.summary.completeTrades).toBe(2)
    expect(reconstruction.summary.openTrades).toBe(0)
  })
})

vi.mock('../../lib/supabase', () => {
  const insertedPayloads: Array<Record<string, unknown>> = []
  const importedTrade = {
    ...defaultTradeInput,
    id: 'existing-import',
    user_id: 'user-1',
    symbol: 'MES',
    trade_date: '2026-03-20',
    side: 'long' as const,
    entry_price: 5100.25,
    exit_price: 5102.25,
    quantity: 1,
    fees: 2.4,
    gross_pnl: 10,
    net_pnl: 7.6,
    risk_reward_ratio: null,
    result: 'win' as const,
    created_at: '2026-03-20T16:00:00.000Z',
    updated_at: '2026-03-20T16:00:00.000Z',
    trade_fingerprint: '2026-03-20|MES|long|5100.2500|5102.2500|1.0000|eval-save',
    import_source: 'generic-order-history-v1',
    imported_at: '2026-03-20T16:00:00.000Z',
    import_warnings: [],
    account_label: 'Eval-Save',
  }

  function buildSelectChain() {
    return {
      eq() {
        return this
      },
      order() {
        return this
      },
      single() {
        return Promise.resolve({ data: importedTrade, error: null })
      },
      then: undefined,
    }
  }

  return {
    __insertedPayloads: insertedPayloads,
    requireSupabaseClient: () => ({
      from(table: string) {
        if (table !== 'trades') {
          throw new Error('Unexpected table')
        }

        return {
          select() {
            return {
              eq() {
                return {
                  order() {
                    return {
                      order() {
                        return Promise.resolve({ data: [importedTrade], error: null })
                      },
                    }
                  },
                  single() {
                    return Promise.resolve({ data: importedTrade, error: null })
                  },
                }
              },
            }
          },
          insert(payload: Record<string, unknown>) {
            insertedPayloads.push(payload)
            return Promise.resolve({ error: null })
          },
          update() {
            return buildSelectChain()
          },
          delete() {
            return { eq() { return this } }
          },
        }
      },
    }),
  }
})

describe('import save safety', async () => {
  const { importTradeBatch } = await import('../../services/trades')
  const supabaseModule = await import('../../lib/supabase') as unknown as { __insertedPayloads: Array<Record<string, unknown>> }

  it('rechecks exact prior imports at save time but allows possible manual duplicates', async () => {
    supabaseModule.__insertedPayloads.length = 0

    const summary = await importTradeBatch('user-1', [
      {
        ...defaultTradeInput,
        trade_date: '2026-03-20',
        symbol: 'MES',
        side: 'long',
        entry_price: 5100.25,
        exit_price: 5102.25,
        quantity: 1,
        fees: 2.4,
        account_label: 'Eval-Save',
        setup_type: 'Import',
      },
      {
        ...defaultTradeInput,
        trade_date: '2026-03-20',
        symbol: 'MES',
        side: 'long',
        entry_price: 5100.25,
        exit_price: 5102.25,
        quantity: 1,
        fees: 2.4,
        account_label: 'Manual-Review',
        setup_type: 'Import',
      },
    ])

    expect(summary.duplicateCount).toBe(1)
    expect(summary.importedCount).toBe(1)
    expect(supabaseModule.__insertedPayloads).toHaveLength(1)
  })
})