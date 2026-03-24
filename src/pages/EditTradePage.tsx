import { useMemo } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { SectionHeader } from '../components/SectionHeader'
import { TradeForm } from '../components/TradeForm'
import { tradeRecordToInput } from '../lib/tradeCalculations'
import { useAuth } from '../hooks/useAuth'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { updateTrade } from '../services/trades'

export function EditTradePage() {
  const navigate = useNavigate()
  const { id } = useParams()
  const { user } = useAuth()
  const { trades, loading, error, replaceTradeRecord } = useTradeWorkspace()

  const trade = useMemo(() => trades.find((item) => item.id === id) ?? null, [id, trades])

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading trade...</div>
  }

  if (error || !trade) {
    return <div className="panel p-6 text-sm text-negative">{error ?? 'Trade not found.'}</div>
  }

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Trade edit"
        title={`Edit ${trade.symbol}`}
        description="Update the raw facts, and the journal will recalculate the derived numbers automatically."
      />
      <TradeForm
        initialTrade={tradeRecordToInput(trade)}
        submitLabel="Update trade"
        savingLabel="Updating trade..."
        cancelHref={`/trades/${trade.id}`}
        onSubmit={async (input) => {
          if (!user) {
            throw new Error('You must be logged in to update trades.')
          }

          const updated = await updateTrade(trade.id, user.id, input)
          replaceTradeRecord(updated)
          navigate(`/trades/${updated.id}`)
        }}
      />
    </div>
  )
}
