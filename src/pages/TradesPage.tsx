import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { SectionHeader } from '../components/SectionHeader'
import { StatusBadge } from '../components/StatusBadge'
import { TradeFiltersPanel } from '../components/trade/TradeFiltersPanel'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { formatCurrency, formatDate } from '../lib/utils'
import { sortTrades } from '../services/analytics'
import type { TradeSort } from '../types/trade'

const defaultSort: TradeSort = {
  field: 'trade_date',
  direction: 'desc',
}

export function TradesPage() {
  const { trades, filteredTrades, loading, error } = useTradeWorkspace()
  const [sort, setSort] = useState<TradeSort>(defaultSort)

  const visibleTrades = useMemo(() => sortTrades(filteredTrades, sort), [filteredTrades, sort])

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading trades...</div>
  }

  if (error) {
    return <div className="panel p-6 text-sm text-negative">{error}</div>
  }

  if (trades.length === 0) {
    return (
      <EmptyState
        title="No trades logged yet"
        description="Trade history becomes the backbone of the dashboard. Add executions so the system can measure setups, mistakes, and consistency."
        actionLabel="Add trade"
        actionHref="/trades/new"
      />
    )
  }

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Trade history"
        title="Review every execution"
        description="Use one consistent filter scope across the journal so the dashboard, trade table, and AI analysis are always talking about the same slice of data."
        actions={
          <Link to="/trades/new" className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90">
            New trade
          </Link>
        }
      />

      <TradeFiltersPanel />

      <section className="panel p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <select
            className="form-control"
            value={`${sort.field}:${sort.direction}`}
            onChange={(event) => {
              const [field, direction] = event.target.value.split(':')
              setSort({ field: field as TradeSort['field'], direction: direction as TradeSort['direction'] })
            }}
          >
            <option value="trade_date:desc">Newest first</option>
            <option value="trade_date:asc">Oldest first</option>
            <option value="net_pnl:desc">Highest PnL</option>
            <option value="net_pnl:asc">Lowest PnL</option>
            <option value="confidence_rating:desc">Highest confidence</option>
            <option value="symbol:asc">Symbol A-Z</option>
          </select>
        </div>
      </section>

      {visibleTrades.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-text-muted">No trades match the active filters.</div>
      ) : (
        <section className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="bg-white/5 text-text-muted">
                <tr>
                  <th className="px-5 py-4 font-medium">Date</th>
                  <th className="px-5 py-4 font-medium">Symbol</th>
                  <th className="px-5 py-4 font-medium">Setup</th>
                  <th className="px-5 py-4 font-medium">Timeframe</th>
                  <th className="px-5 py-4 font-medium">Market</th>
                  <th className="px-5 py-4 font-medium">Plan</th>
                  <th className="px-5 py-4 font-medium">PnL</th>
                  <th className="px-5 py-4 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleTrades.map((trade) => (
                  <tr key={trade.id} className="border-t border-border/70 text-text transition hover:bg-white/4">
                    <td className="px-5 py-4">
                      <Link to={`/trades/${trade.id}`} className="font-medium text-text hover:text-accent">
                        {formatDate(trade.trade_date)}
                      </Link>
                      <p className="mt-1 text-xs text-text-muted">{trade.trade_time ?? 'No time captured'}</p>
                    </td>
                    <td className="px-5 py-4">{trade.symbol}</td>
                    <td className="px-5 py-4">{trade.setup_type}</td>
                    <td className="px-5 py-4">{trade.timeframe}</td>
                    <td className="px-5 py-4 text-text-muted">{trade.market_condition ?? 'Unspecified'}</td>
                    <td className="px-5 py-4">
                      <StatusBadge label={trade.followed_plan ? 'Followed plan' : 'Broke plan'} tone={trade.followed_plan ? 'positive' : 'negative'} />
                    </td>
                    <td className={`px-5 py-4 font-medium ${trade.net_pnl >= 0 ? 'text-positive' : 'text-negative'}`}>
                      {formatCurrency(trade.net_pnl)}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-2">
                        <StatusBadge label={trade.result} tone={trade.result === 'win' ? 'positive' : trade.result === 'loss' ? 'negative' : 'neutral'} />
                        {trade.mistake_flag ? <StatusBadge label="Mistake" tone="warning" /> : null}
                        <Link to={`/trades/${trade.id}/edit`} className="rounded-full border border-border px-3 py-1 text-xs text-text-muted transition hover:border-border-strong hover:text-text">
                          Edit
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
