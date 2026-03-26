import { StatusBadge } from '../StatusBadge'
import type { TradeRecord } from '../../types/trade'

interface ImportSourceBadgeProps {
  trade: Pick<TradeRecord, 'import_source' | 'is_auto_imported'>
}

export function ImportSourceBadge({ trade }: ImportSourceBadgeProps) {
  if (!trade.is_auto_imported || !trade.import_source) {
    return <StatusBadge label="Manual" tone="neutral" />
  }

  if (trade.import_source === 'csv') {
    return <StatusBadge label="CSV" tone="positive" />
  }

  if (trade.import_source === 'tradovate') {
    return <StatusBadge label="Tradovate" tone="positive" />
  }

  return <StatusBadge label={trade.import_source} tone="neutral" />
}