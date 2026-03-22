import { afterEach, describe, expect, it } from 'vitest'
import { calculateTradeBreakdown } from './tradeCalculations'
import { registerRuntimeInstrumentLookupRows, resetRuntimeInstrumentRegistry } from './instruments'
import type { TradeInput } from '../types/trade'

function buildTrade(overrides: Partial<TradeInput>): TradeInput {
  return {
    trade_date: '2026-03-21',
    symbol: 'MES',
    side: 'long',
    entry_price: 5000,
    exit_price: 5010,
    quantity: 1,
    stop_loss: 4995,
    take_profit: 5015,
    fees: 0,
    timeframe: '5m',
    setup_type: 'Breakout',
    confidence_rating: 7,
    mistake_flag: false,
    mistake_type: null,
    followed_plan: true,
    trade_notes: null,
    mistake_notes: null,
    tags: [],
    screenshot_urls: [],
    account_label: 'Main',
    market_condition: null,
    pnl_override_enabled: false,
    pnl_override_gross: null,
    pnl_override_net: null,
    import_source: null,
    imported_at: null,
    trade_fingerprint: null,
    import_warnings: [],
    ...overrides,
  }
}

afterEach(() => {
  resetRuntimeInstrumentRegistry()
})

describe('calculateTradeBreakdown', () => {
  it('calculates MES long trades using simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'MES', entry_price: 5000, exit_price: 5010, quantity: 1 }),
    )

    expect(result.normalizedSymbol).toBe('MES')
    expect(result.incrementLabel).toBe('ticks')
    expect(result.incrementsMoved).toBe(40)
    expect(result.grossPnl).toBe(10)
    expect(result.netPnl).toBe(10)
    expect(result.result).toBe('win')
  })

  it('calculates MES short trades for multiple contracts with simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'MES', side: 'short', entry_price: 5000, exit_price: 4995, quantity: 2 }),
    )

    expect(result.incrementsMoved).toBe(20)
    expect(result.grossPnl).toBe(10)
    expect(result.netPnl).toBe(10)
  })

  it('calculates MNQ long trades with simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'mnq', entry_price: 18000, exit_price: 18020, quantity: 1 }),
    )

    expect(result.normalizedSymbol).toBe('MNQ')
    expect(result.incrementsMoved).toBe(80)
    expect(result.grossPnl).toBe(20)
  })

  it('calculates MCL using simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'MCL', entry_price: 72.15, exit_price: 72.65, quantity: 1 }),
    )

    expect(result.incrementsMoved).toBe(50)
    expect(result.grossPnl).toBe(0.5)
  })

  it('subtracts fees from losing trades', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'ES', entry_price: 5000, exit_price: 4999, quantity: 1, fees: 4.5 }),
    )

    expect(result.incrementsMoved).toBe(-4)
    expect(result.grossPnl).toBe(-1)
    expect(result.netPnl).toBe(-5.5)
    expect(result.result).toBe('loss')
  })

  it('handles breakeven trades with zero fees', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'NQ', entry_price: 20000, exit_price: 20000, quantity: 1, fees: 0 }),
    )

    expect(result.grossPnl).toBe(0)
    expect(result.netPnl).toBe(0)
    expect(result.result).toBe('breakeven')
  })

  it('normalizes continuous symbols like MES1! and NQ1!', () => {
    const mesResult = calculateTradeBreakdown(
      buildTrade({ symbol: 'MES1!', entry_price: 5000, exit_price: 5001, quantity: 1 }),
    )
    const nqResult = calculateTradeBreakdown(
      buildTrade({ symbol: 'NQ1!', entry_price: 20000, exit_price: 20001, quantity: 1 }),
    )

    expect(mesResult.normalizedSymbol).toBe('MES')
    expect(nqResult.normalizedSymbol).toBe('NQ')
  })

  it('normalizes slash forex symbols and calculates EURUSD with simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'EUR/USD', entry_price: 1.08, exit_price: 1.085, quantity: 0.5 }),
    )

    expect(result.normalizedSymbol).toBe('EURUSD')
    expect(result.quantityLabel).toBe('Lots')
    expect(result.incrementLabel).toBe('pips')
    expect(result.incrementsMoved).toBe(50)
    expect(result.incrementValue).toBe(10)
    expect(result.grossPnl).toBe(0.00)
  })

  it('calculates GBPUSD short trades with fees using simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'GBPUSD', side: 'short', entry_price: 1.275, exit_price: 1.27, quantity: 1.2, fees: 7.25 }),
    )

    expect(result.incrementsMoved).toBe(50)
    expect(result.grossPnl).toBe(0.01)
    expect(result.netPnl).toBe(-7.24)
    expect(result.result).toBe('loss')
  })

  it('calculates USDJPY with simple price move math', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'USDJPY', entry_price: 150, exit_price: 150.5, quantity: 1 }),
    )

    expect(result.incrementLabel).toBe('pips')
    expect(result.incrementsMoved).toBe(50)
    expect(result.incrementValue).toBeCloseTo(6.6445, 4)
    expect(result.grossPnl).toBe(0.5)
  })

  it('supports manual net override and derives gross from fees', () => {
    const result = calculateTradeBreakdown(
      buildTrade({
        symbol: 'MES',
        entry_price: 5000,
        exit_price: 5010,
        quantity: 1,
        fees: 4,
        pnl_override_enabled: true,
        pnl_override_gross: null,
        pnl_override_net: 61,
      }),
    )

    expect(result.pnlOverrideEnabled).toBe(true)
    expect(result.calculatedGrossPnl).toBe(10)
    expect(result.calculatedNetPnl).toBe(6)
    expect(result.grossPnl).toBe(65)
    expect(result.netPnl).toBe(61)
    expect(result.result).toBe('win')
  })

  it('supports manual gross override and derives net from fees', () => {
    const result = calculateTradeBreakdown(
      buildTrade({
        symbol: 'GBPUSD',
        side: 'short',
        entry_price: 1.275,
        exit_price: 1.27,
        quantity: 1,
        fees: 5,
        pnl_override_enabled: true,
        pnl_override_gross: -125,
        pnl_override_net: null,
      }),
    )

    expect(result.pnlOverrideEnabled).toBe(true)
    expect(result.grossPnl).toBe(-125)
    expect(result.netPnl).toBe(-130)
    expect(result.result).toBe('loss')
  })

  it('allows unsupported symbols without requiring an override', () => {
    const result = calculateTradeBreakdown(
      buildTrade({
        symbol: 'EURGBP',
        entry_price: 0.856,
        exit_price: 0.859,
        quantity: 1,
        fees: 8,
      }),
    )

    expect(result.validations).toHaveLength(0)
    expect(result.grossPnl).toBe(0)
    expect(result.netPnl).toBe(-8)
  })

  it('calculates runtime-registered crypto instruments via alias resolution with simple price move math', () => {
    registerRuntimeInstrumentLookupRows([
      {
        instrument_id: 'btcusd-runtime',
        canonical_symbol: 'BTCUSD',
        lookup_symbol: 'BTCUSD',
        match_source: 'symbol',
        exchange: null,
        asset_type: 'crypto',
        price_scale: 2,
        tick_size: 1,
        value_per_tick: 1,
        contract_multiplier: 1,
        quote_currency: 'USD',
        is_active: true,
      },
      {
        instrument_id: 'btcusd-runtime',
        canonical_symbol: 'BTCUSD',
        lookup_symbol: 'BITSTAMP:BTCUSD',
        match_source: 'alias',
        exchange: 'BITSTAMP',
        asset_type: 'crypto',
        price_scale: 2,
        tick_size: 1,
        value_per_tick: 1,
        contract_multiplier: 1,
        quote_currency: 'USD',
        is_active: true,
      },
    ])

    const result = calculateTradeBreakdown(
      buildTrade({
        symbol: 'BITSTAMP:BTCUSD',
        entry_price: 100000,
        exit_price: 100250,
        quantity: 0.5,
      }),
    )

    expect(result.normalizedSymbol).toBe('BTCUSD')
    expect(result.quantityLabel).toBe('Units')
    expect(result.incrementLabel).toBe('ticks')
    expect(result.incrementsMoved).toBe(250)
    expect(result.grossPnl).toBe(125)
    expect(result.netPnl).toBe(125)
  })

  it('does not reject prices that do not align with tick size', () => {
    const result = calculateTradeBreakdown(
      buildTrade({ symbol: 'MES', entry_price: 5000.1, exit_price: 5001, quantity: 1 }),
    )

    expect(result.validations.some((item) => item.field === 'entry_price')).toBe(false)
    expect(result.grossPnl).toBe(0.9)
  })
})