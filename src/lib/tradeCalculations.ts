import { getQuantityLabel, getTradeInstrument, type TradeInstrument } from './instruments'
import type { TradeInput, TradeResult, TradeSide } from '../types/trade'

export interface TradeCalculationValidation {
  field: 'symbol' | 'entry_price' | 'exit_price' | 'quantity' | 'stop_loss' | 'take_profit'
  message: string
}

export interface TradeCalculationBreakdown {
  inputSymbol: string
  normalizedSymbol: string
  instrument: TradeInstrument | null
  side: TradeSide
  entryPrice: number
  exitPrice: number
  quantity: number
  quantityLabel: string
  priceMove: number
  priceIncrement: number | null
  incrementLabel: 'ticks' | 'pips' | null
  incrementValue: number | null
  incrementsMoved: number | null
  grossPnl: number
  fees: number
  netPnl: number
  calculatedGrossPnl: number
  calculatedNetPnl: number
  pnlOverrideEnabled: boolean
  pnlOverrideGross: number | null
  pnlOverrideNet: number | null
  result: TradeResult
  riskRewardRatio: number | null
  validations: TradeCalculationValidation[]
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function getPriceMove(side: TradeSide, entryPrice: number, exitPrice: number) {
  return side === 'long' ? exitPrice - entryPrice : entryPrice - exitPrice
}

function getRiskRewardRatio(input: TradeInput) {
  if (input.stop_loss === null || input.take_profit === null) {
    return null
  }

  const riskPerUnit =
    input.side === 'long'
      ? input.entry_price - input.stop_loss
      : input.stop_loss - input.entry_price
  const rewardPerUnit =
    input.side === 'long'
      ? input.take_profit - input.entry_price
      : input.entry_price - input.take_profit

  if (riskPerUnit <= 0 || rewardPerUnit <= 0) {
    return null
  }

  return round(rewardPerUnit / riskPerUnit, 2)
}

function getResultFromNetPnl(netPnl: number): TradeResult {
  const rounded = round(netPnl, 2)

  if (rounded > 0) {
    return 'win'
  }

  if (rounded < 0) {
    return 'loss'
  }

  return 'breakeven'
}

function resolvePnlOverride(input: TradeInput) {
  if (!input.pnl_override_enabled) {
    return {
      enabled: false,
      gross: null,
      net: null,
      validation: null,
    }
  }

  const hasGross = input.pnl_override_gross !== null
  const hasNet = input.pnl_override_net !== null

  if (!hasGross && !hasNet) {
    return {
      enabled: true,
      gross: null,
      net: null,
      validation: 'Enter a manual gross or net PnL when override is enabled.',
    }
  }

  const gross = hasGross
    ? round(input.pnl_override_gross ?? 0, 2)
    : round((input.pnl_override_net ?? 0) + input.fees, 2)
  const net = hasNet ? round(input.pnl_override_net ?? 0, 2) : round(gross - input.fees, 2)

  return {
    enabled: true,
    gross,
    net,
    validation: null,
  }
}

function getPriceIncrement(instrument: TradeInstrument) {
  if (instrument.marketType === 'forex') {
    return instrument.pipSize
  }

  return instrument.tickSize
}

function getIncrementLabel(instrument: TradeInstrument) {
  return instrument.marketType === 'forex' ? 'pips' : 'ticks'
}

function getIncrementValue(instrument: TradeInstrument, exitPrice: number) {
  if (instrument.marketType === 'futures') {
    return instrument.tickValue
  }

  if (instrument.marketType === 'forex') {
    const quotePerPip = instrument.pipSize * instrument.standardLotSize

    if (instrument.quoteCurrency === 'USD') {
      return quotePerPip
    }

    if (instrument.baseCurrency === 'USD') {
      return quotePerPip / exitPrice
    }

    return null
  }

  return instrument.tickValue
}

function validateTradeInput(input: TradeInput, instrument: TradeInstrument | null) {
  const validations: TradeCalculationValidation[] = []
  const pnlOverride = resolvePnlOverride(input)

  if (input.entry_price <= 0) {
    validations.push({ field: 'entry_price', message: 'Entry price must be greater than zero.' })
  }

  if (input.exit_price <= 0) {
    validations.push({ field: 'exit_price', message: 'Exit price must be greater than zero.' })
  }

  if (input.quantity <= 0) {
    validations.push({
      field: 'quantity',
      message: `${getQuantityLabel(instrument)} must be greater than zero.`,
    })
  }

  if (
    instrument
    && (instrument.quantityMode === 'integer-contracts' || instrument.quantityMode === 'integer-shares')
    && !Number.isInteger(input.quantity)
  ) {
    validations.push({
      field: 'quantity',
      message: `${getQuantityLabel(instrument)} must be a whole number greater than zero.`,
    })
  }

  if (pnlOverride.validation) {
    validations.push({
      field: 'quantity',
      message: pnlOverride.validation,
    })
  }

  return validations
}

export function calculateTradeBreakdown(input: TradeInput): TradeCalculationBreakdown {
  const { normalizedSymbol, instrument } = getTradeInstrument(input.symbol)
  const validations = validateTradeInput(input, instrument)
  const priceMove = round(getPriceMove(input.side, input.entry_price, input.exit_price), 8)
  const riskRewardRatio = getRiskRewardRatio(input)
  const pnlOverride = resolvePnlOverride(input)
  const quantityLabel = getQuantityLabel(instrument)
  const priceIncrement = instrument ? getPriceIncrement(instrument) : null
  const incrementLabel = instrument ? getIncrementLabel(instrument) : null
  const incrementValue = instrument ? getIncrementValue(instrument, input.exit_price) : null
  const incrementsMoved = priceIncrement ? round(priceMove / priceIncrement, 4) : null
  const calculatedGrossPnl = round(priceMove * input.quantity, 2)
  const calculatedNetPnl = round(calculatedGrossPnl - input.fees, 2)
  const grossPnl = pnlOverride.gross ?? calculatedGrossPnl
  const netPnl = pnlOverride.net ?? calculatedNetPnl

  if (validations.length > 0) {
    return {
      inputSymbol: input.symbol,
      normalizedSymbol,
      instrument,
      side: input.side,
      entryPrice: input.entry_price,
      exitPrice: input.exit_price,
      quantity: input.quantity,
      quantityLabel,
      priceMove,
      priceIncrement,
      incrementLabel,
      incrementValue,
      incrementsMoved,
      grossPnl,
      fees: input.fees,
      netPnl,
      calculatedGrossPnl,
      calculatedNetPnl,
      pnlOverrideEnabled: pnlOverride.enabled,
      pnlOverrideGross: pnlOverride.gross,
      pnlOverrideNet: pnlOverride.net,
      result: getResultFromNetPnl(netPnl),
      riskRewardRatio,
      validations,
    }
  }

  return {
    inputSymbol: input.symbol,
    normalizedSymbol,
    instrument,
    side: input.side,
    entryPrice: input.entry_price,
    exitPrice: input.exit_price,
    quantity: input.quantity,
    quantityLabel,
    priceMove,
    priceIncrement,
    incrementLabel,
    incrementValue,
    incrementsMoved,
    grossPnl,
    fees: input.fees,
    netPnl,
    calculatedGrossPnl,
    calculatedNetPnl,
    pnlOverrideEnabled: pnlOverride.enabled,
    pnlOverrideGross: pnlOverride.gross,
    pnlOverrideNet: pnlOverride.net,
    result: getResultFromNetPnl(netPnl),
    riskRewardRatio,
    validations,
  }
}

export function deriveTradeFields(input: TradeInput) {
  const breakdown = calculateTradeBreakdown(input)

  if (breakdown.validations.length > 0) {
    throw new Error(breakdown.validations.map((item) => item.message).join(' '))
  }

  return {
    gross_pnl: breakdown.grossPnl,
    net_pnl: breakdown.netPnl,
    result: breakdown.result,
    risk_reward_ratio: breakdown.riskRewardRatio,
  }
}