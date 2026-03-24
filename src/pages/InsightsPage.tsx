import { EmptyState } from '../components/EmptyState'
import { SectionHeader } from '../components/SectionHeader'
import { SimpleBarChart } from '../components/charts/SimpleBarChart'
import { TradeFiltersPanel } from '../components/trade/TradeFiltersPanel'
import { BreakdownTable } from '../components/ui/BreakdownTable'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { buildDashboardSummary, buildInsights } from '../services/analytics'

export function InsightsPage() {
  const { trades, filteredTrades, loading, error } = useTradeWorkspace()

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

  const summary = buildDashboardSummary(filteredTrades)
  const insights = buildInsights(filteredTrades)

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Performance truths"
        title="Keep what pays, cut what leaks"
        description="These observations stay rule-based and grounded in the current filter scope."
      />

      <TradeFiltersPanel showSearch={false} />

      {filteredTrades.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-text-muted">No trades match the active filter scope.</div>
      ) : (
        <>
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
              <p className="text-xs uppercase tracking-[0.22em] text-accent">Followed plan vs broke plan</p>
              <div className="mt-6">
                <SimpleBarChart data={summary.performanceByFollowedPlan.map((group) => ({ label: group.name, value: group.netPnl }))} />
              </div>
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <BreakdownTable title="Time of day" rows={summary.performanceByTimeOfDay} />
            <BreakdownTable title="Market condition" rows={summary.performanceByMarketCondition.slice(0, 8)} />
          </section>
        </>
      )}
    </div>
  )
}
