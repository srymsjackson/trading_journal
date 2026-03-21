import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { SectionHeader } from '../components/SectionHeader'
import { SimpleBarChart } from '../components/charts/SimpleBarChart'
import { useTradeCollection } from '../hooks/useTradeCollection'
import { buildMistakeSummary } from '../services/analytics'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

export function MistakesPage() {
  const { trades, loading, error } = useTradeCollection()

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

  const summary = buildMistakeSummary(trades)
  const mistakeTrades = trades.filter((trade) => trade.mistake_flag)

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Mistake analysis"
        title="Find the behaviors that keep costing money"
        description="This page isolates trades that broke process so the cost of indiscipline stays visible."
      />

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard label="Mistake trades" value={String(summary.totalMistakeTrades)} />
        <MetricCard label="Mistake PnL" value={formatCurrency(summary.totalMistakePnl)} tone={summary.totalMistakePnl >= 0 ? 'default' : 'negative'} />
        <MetricCard label="Avoidable losses" value={formatCurrency(summary.avoidableLosses)} tone="negative" />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Mistake types by net PnL</p>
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
                  <th className="px-4 py-3 font-medium">Mistake type</th>
                  <th className="px-4 py-3 font-medium">Setup</th>
                  <th className="px-4 py-3 font-medium">Net PnL</th>
                </tr>
              </thead>
              <tbody>
                {mistakeTrades.map((trade) => (
                  <tr key={trade.id} className="border-t border-border/70">
                    <td className="px-4 py-3 text-text">{trade.trade_date}</td>
                    <td className="px-4 py-3 text-text">{trade.symbol}</td>
                    <td className="px-4 py-3 text-text">{trade.mistake_type ?? 'Unspecified'}</td>
                    <td className="px-4 py-3 text-text-muted">{trade.setup_type}</td>
                    <td className={`px-4 py-3 ${trade.net_pnl >= 0 ? 'text-positive' : 'text-negative'}`}>{formatCurrency(trade.net_pnl)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  )
}