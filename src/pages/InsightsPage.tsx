import { EmptyState } from '../components/EmptyState'
import { SectionHeader } from '../components/SectionHeader'
import { SimpleBarChart } from '../components/charts/SimpleBarChart'
import { useTradeCollection } from '../hooks/useTradeCollection'
import { buildDashboardSummary, buildInsights } from '../services/analytics'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

export function InsightsPage() {
  const { trades, loading, error } = useTradeCollection()

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading insights...</div>
  }

  if (error) {
    return <div className="panel p-6 text-sm text-negative">{error}</div>
  }

  if (trades.length === 0) {
    return (
      <EmptyState
        title="Insights need real trade history"
        description="As trade count grows, the journal can separate genuine edge from random noise."
        actionLabel="Add trade"
        actionHref="/trades/new"
      />
    )
  }

  const summary = buildDashboardSummary(trades)
  const insights = buildInsights(trades)

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Performance truths"
        title="Keep doing what earns, stop repeating what leaks"
        description="These observations are rule-based and grounded in the journal. Nothing here is synthetic coaching language."
      />

      <section className="grid gap-4 xl:grid-cols-3">
        {insights.map((insight) => (
          <article key={insight.id} className="panel p-6">
            <p className="text-xs uppercase tracking-[0.22em] text-accent">{insight.title}</p>
            <p className="mt-4 text-lg font-medium text-text">{insight.finding}</p>
            <p className="mt-3 text-sm leading-6 text-text-muted">{insight.evidence}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Performance by day</p>
          <div className="mt-6">
            <SimpleBarChart data={summary.performanceByDay.map((group) => ({ label: group.name, value: group.netPnl }))} />
          </div>
        </div>
        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Long vs short</p>
          <div className="mt-6">
            <SimpleBarChart data={summary.longShortPerformance.map((group) => ({ label: group.name, value: group.netPnl }))} />
          </div>
        </div>
      </section>

      <section className="panel p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Edge map</p>
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-white/5 text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Dimension</th>
                <th className="px-4 py-3 font-medium">Group</th>
                <th className="px-4 py-3 font-medium">Trades</th>
                <th className="px-4 py-3 font-medium">Win rate</th>
                <th className="px-4 py-3 font-medium">Net PnL</th>
                <th className="px-4 py-3 font-medium">Expectancy</th>
              </tr>
            </thead>
            <tbody>
              {[
                ...summary.performanceBySetup.map((group) => ({ dimension: 'Setup', group })),
                ...summary.performanceByTimeframe.map((group) => ({ dimension: 'Timeframe', group })),
                ...summary.longShortPerformance.map((group) => ({ dimension: 'Side', group })),
              ].map(({ dimension, group }) => (
                <tr key={`${dimension}-${group.name}`} className="border-t border-border/70">
                  <td className="px-4 py-3 text-text-muted">{dimension}</td>
                  <td className="px-4 py-3 text-text">{group.name}</td>
                  <td className="px-4 py-3 text-text">{group.trades}</td>
                  <td className="px-4 py-3 text-text">{group.winRate.toFixed(1)}%</td>
                  <td className={`px-4 py-3 ${group.netPnl >= 0 ? 'text-positive' : 'text-negative'}`}>{formatCurrency(group.netPnl)}</td>
                  <td className={`px-4 py-3 ${group.expectancy >= 0 ? 'text-positive' : 'text-negative'}`}>{formatCurrency(group.expectancy)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}