import { Link } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { SectionHeader } from '../components/SectionHeader'
import { StatusBadge } from '../components/StatusBadge'
import { TradeForm } from '../components/TradeForm'
import { defaultTradeFilters } from '../constants/trading'
import { useAppSettings } from '../hooks/useAppSettings'
import { useTradeCollection } from '../hooks/useTradeCollection'
import { formatQuantity } from '../lib/formatters'
import { filterTrades, sortTrades } from '../services/analytics'
import type { TradeRecord } from '../types/trade'
import type { TradeFilters, TradeSort } from '../types/trade'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

const defaultSort: TradeSort = {
  field: 'trade_date',
  direction: 'desc',
}

export function TradesPage() {
  const { preferredAccounts } = useAppSettings()
  const { trades, loading, error, refresh } = useTradeCollection()
  const [filters, setFilters] = useState<TradeFilters>(defaultTradeFilters)
  const [sort, setSort] = useState<TradeSort>(defaultSort)
  const [editingTrade, setEditingTrade] = useState<TradeRecord | null>(null)

  const filteredTrades = useMemo(() => sortTrades(filterTrades(trades, filters), sort), [filters, sort, trades])

  function updateFilter<K extends keyof TradeFilters>(field: K, value: TradeFilters[K]) {
    setFilters((current) => ({ ...current, [field]: value }))
  }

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
        description="Filter the journal by symbol, setup, side, timeframe, result, and mistake state so recurring patterns surface quickly."
        actions={
          <div className="flex flex-wrap gap-3">
            <Link to="/trades/import" className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
              Import CSV
            </Link>
            <Link to="/trades/new" className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90">
              New trade
            </Link>
          </div>
        }
      />

      <section className="panel p-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <input className="form-control" placeholder="Search symbol, setup, notes" value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} />
          <input className="form-control" placeholder="Symbol" value={filters.symbol} onChange={(event) => updateFilter('symbol', event.target.value.toUpperCase())} />
          <input className="form-control" list="account-filter-options" placeholder="Account" value={filters.accountLabel} onChange={(event) => updateFilter('accountLabel', event.target.value)} />
          <datalist id="account-filter-options">
            {preferredAccounts.map((account) => (
              <option key={account} value={account} />
            ))}
          </datalist>
          <input className="form-control" placeholder="Setup type" value={filters.setupType} onChange={(event) => updateFilter('setupType', event.target.value)} />
          <input className="form-control" placeholder="Timeframe" value={filters.timeframe} onChange={(event) => updateFilter('timeframe', event.target.value)} />
          <select className="form-control" value={filters.side} onChange={(event) => updateFilter('side', event.target.value as TradeFilters['side'])}>
            <option value="all">All sides</option>
            <option value="long">Long</option>
            <option value="short">Short</option>
          </select>
          <select className="form-control" value={filters.result} onChange={(event) => updateFilter('result', event.target.value as TradeFilters['result'])}>
            <option value="all">All results</option>
            <option value="win">Win</option>
            <option value="loss">Loss</option>
            <option value="breakeven">Breakeven</option>
          </select>
          <select className="form-control" value={filters.mistakeMode} onChange={(event) => updateFilter('mistakeMode', event.target.value as TradeFilters['mistakeMode'])}>
            <option value="all">All trades</option>
            <option value="mistake">Mistakes</option>
            <option value="clean">Non-mistakes</option>
          </select>
          <select className="form-control" value={`${sort.field}:${sort.direction}`} onChange={(event) => {
            const [field, direction] = event.target.value.split(':')
            setSort({ field: field as TradeSort['field'], direction: direction as TradeSort['direction'] })
          }}>
            <option value="trade_date:desc">Newest first</option>
            <option value="trade_date:asc">Oldest first</option>
            <option value="net_pnl:desc">Highest PnL</option>
            <option value="net_pnl:asc">Lowest PnL</option>
            <option value="confidence_rating:desc">Highest confidence</option>
          </select>
          <input className="form-control" type="date" value={filters.startDate} onChange={(event) => updateFilter('startDate', event.target.value)} />
          <input className="form-control" type="date" value={filters.endDate} onChange={(event) => updateFilter('endDate', event.target.value)} />
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-white/5 text-text-muted">
              <tr>
                <th className="px-5 py-4 font-medium">Date</th>
                <th className="px-5 py-4 font-medium">Symbol</th>
                <th className="px-5 py-4 font-medium">Account</th>
                <th className="px-5 py-4 font-medium">Setup</th>
                <th className="px-5 py-4 font-medium">Timeframe</th>
                <th className="px-5 py-4 font-medium">Side</th>
                <th className="px-5 py-4 font-medium">Size</th>
                <th className="px-5 py-4 font-medium">Confidence</th>
                <th className="px-5 py-4 font-medium">PnL</th>
                <th className="px-5 py-4 font-medium">Result</th>
                <th className="px-5 py-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTrades.map((trade) => (
                <tr key={trade.id} className="border-t border-border/70 text-text transition hover:bg-white/4">
                  <td className="px-5 py-4">
                    <Link to={`/trades/${trade.id}`} className="font-medium text-text hover:text-accent">
                      {trade.trade_date}
                    </Link>
                  </td>
                  <td className="px-5 py-4">{trade.symbol}</td>
                  <td className="px-5 py-4 text-text-muted">{trade.account_label ?? 'Unassigned'}</td>
                  <td className="px-5 py-4">{trade.setup_type}</td>
                  <td className="px-5 py-4">{trade.timeframe}</td>
                  <td className="px-5 py-4 capitalize">{trade.side}</td>
                  <td className="px-5 py-4">{formatQuantity(trade.quantity, trade.symbol)}</td>
                  <td className="px-5 py-4">{trade.confidence_rating}</td>
                  <td className={`px-5 py-4 font-medium ${trade.net_pnl >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {formatCurrency(trade.net_pnl)}
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-2">
                      <StatusBadge label={trade.result} tone={trade.result === 'win' ? 'positive' : trade.result === 'loss' ? 'negative' : 'neutral'} />
                      {trade.mistake_flag ? <StatusBadge label="Mistake" tone="warning" /> : null}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <button type="button" onClick={() => setEditingTrade(trade)} className="rounded-xl border border-border px-3 py-2 text-xs uppercase tracking-[0.16em] text-text-muted transition hover:border-border-strong hover:bg-white/5 hover:text-text">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {editingTrade ? (
        <section className="panel-strong p-6">
          <SectionHeader
            eyebrow="Edit trade"
            title={`${editingTrade.symbol} on ${editingTrade.trade_date}`}
            description="Edit the original execution directly from the journal without leaving the trade history workflow."
          />
          <div className="mt-6">
            <TradeForm
              mode="edit"
              tradeId={editingTrade.id}
              initialValues={editingTrade}
              onCancel={() => setEditingTrade(null)}
              onSaved={() => {
                setEditingTrade(null)
                void refresh()
              }}
            />
          </div>
        </section>
      ) : null}
    </div>
  )
}