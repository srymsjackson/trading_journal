import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { SectionHeader } from '../components/SectionHeader'
import { SimpleBarChart } from '../components/charts/SimpleBarChart'
import { TradeFiltersPanel } from '../components/trade/TradeFiltersPanel'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { formatCurrency } from '../lib/utils'
import { buildMistakeSummary } from '../services/analytics'

export function MistakesPage() {
  const { trades, filteredTrades, loading, error } = useTradeWorkspace()

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading mistakes...</div>
  }

  if (error) {
    return <div className="panel p-6 text-sm text-negative">{error}</div>
  }

  if (trades.length === 0) {
    return (
      <EmptyState
        title="No data for mistake analysis yet"
        description="Mark trades honestly and the system will show what behaviors deserve immediate correction."
        actionLabel="Add trade"
        actionHref="/trades/new"
      />
    )
  }

  const summary = buildMistakeSummary(filteredTrades)
  const mistakeTrades = filteredTrades.filter((trade) => trade.mistake_flag)

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Mistake analysis"
        title="Find the behaviors that keep costing money"
        description="This page isolates process breaks inside the same global filter scope used by the dashboard and AI companion."
      />

      <TradeFiltersPanel showSearch={false} />

      {filteredTrades.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-text-muted">No trades match the active filter scope.</div>
      ) : mistakeTrades.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-text-muted">No trades in this scope are marked as mistakes.</div>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-3">
            <MetricCard label="Mistake trades" value={String(summary.totalMistakeTrades)} />
            <MetricCard label="Mistake PnL" value={formatCurrency(summary.totalMistakePnl)} tone={summary.totalMistakePnl >= 0 ? 'default' : 'negative'} />
            <MetricCard label="Avoidable losses" value={formatCurrency(summary.avoidableLosses)} tone="negative" />
          </section>

          <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="panel p-6">
              <p className="text-xs uppercase tracking-[0.22em] text-accent">Mistake tags by net PnL</p>
              <div className="mt-6">
                <SimpleBarChart data={summary.groups.map((group) => ({ label: group.name, value: group.netPnl }))} />
              </div>
            </div>

            <div className="panel p-6">
              <p className="text-xs uppercase tracking-[0.22em] text-accent">Mistake log</p>
              <div className="mt-5 overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead className="bg-white/5 text-text-muted">
                    <tr>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Symbol</th>
                      <th className="px-4 py-3 font-medium">Mistake tags</th>
                      <th className="px-4 py-3 font-medium">Setup</th>
                      <th className="px-4 py-3 font-medium">Net PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mistakeTrades.map((trade) => (
                      <tr key={trade.id} className="border-t border-border/70">
                        <td className="px-4 py-3 text-text">{trade.trade_date}</td>
                        <td className="px-4 py-3 text-text">{trade.symbol}</td>
                        <td className="px-4 py-3 text-text">{trade.mistake_tags.length > 0 ? trade.mistake_tags.join(', ') : trade.mistake_type ?? 'Unspecified'}</td>
                        <td className="px-4 py-3 text-text-muted">{trade.setup_type}</td>
                        <td className={`px-4 py-3 ${trade.net_pnl >= 0 ? 'text-positive' : 'text-negative'}`}>{formatCurrency(trade.net_pnl)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
