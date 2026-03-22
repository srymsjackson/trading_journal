import { getTradeInstrument } from './instruments'

export function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

export function formatPrice(value: number, symbol?: string) {
  const instrument = symbol ? getTradeInstrument(symbol).instrument : null
  const decimalPlaces = instrument
    ? Math.max(
        0,
        (instrument.marketType === 'forex' ? instrument.pipSize : instrument.tickSize)
          .toString()
          .split('.')[1]?.length ?? 0,
      )
    : 2

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: Math.max(decimalPlaces, 2),
  }).format(value)
}

export function formatQuantity(value: number, symbol?: string) {
  const instrument = symbol ? getTradeInstrument(symbol).instrument : null
  const maximumFractionDigits = instrument?.quantityMode === 'decimal-lots'
    ? 2
    : instrument?.quantityMode === 'decimal-units'
      ? 4
      : 0

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  }).format(value)
}