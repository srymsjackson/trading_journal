import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { SectionHeader } from '../components/SectionHeader'
import { SimpleBarChart } from '../components/charts/SimpleBarChart'
import { SimpleLineChart } from '../components/charts/SimpleLineChart'
import { useTradeCollection } from '../hooks/useTradeCollection'
import { buildDashboardSummary, buildInsights } from '../services/analytics'

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value)
}

function formatPercent(value: number) {
  return `${value.toFixed(1)}%`
}

export function DashboardPage() {
  const { trades, loading, error } = useTradeCollection()

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading dashboard...</div>
  }

  if (error) {
    return <div className="panel p-6 text-sm text-negative">{error}</div>
  }

  if (trades.length === 0) {
    return (
      <EmptyState
        title="Log your first trade"
        description="The dashboard becomes useful as soon as the journal has real executions to measure. Start with a single trade and the analytics will build from there."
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
        eyebrow="Performance snapshot"
        title="What your trading is saying right now"
        description="This dashboard is built to answer whether the process is improving, where edge exists, and where discipline is leaking money."
        actions={
          <Link to="/trades/new" className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90">
            Log trade
          </Link>
        }
      />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Total PnL" value={formatCurrency(summary.totalPnl)} tone={summary.totalPnl >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="Win rate" value={formatPercent(summary.winRate)} helper={`${summary.totalTrades} total trades`} />
        <MetricCard label="Expectancy / trade" value={formatCurrency(summary.expectancyPerTrade)} tone={summary.expectancyPerTrade >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="Mistake rate" value={formatPercent(summary.mistakeRate)} tone={summary.mistakeRate > 30 ? 'negative' : 'default'} />
        <MetricCard label="Daily PnL" value={formatCurrency(summary.dailyPnl)} tone={summary.dailyPnl >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="Weekly PnL" value={formatCurrency(summary.weeklyPnl)} tone={summary.weeklyPnl >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="Monthly PnL" value={formatCurrency(summary.monthlyPnl)} tone={summary.monthlyPnl >= 0 ? 'positive' : 'negative'} />
        <MetricCard label="Average R:R" value={summary.averageRiskReward === null ? 'N/A' : `${summary.averageRiskReward.toFixed(2)}R`} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="panel-strong p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Equity curve</p>
          <h3 className="mt-2 text-xl font-semibold text-text">Accumulated net PnL</h3>
          <p className="mt-2 text-sm text-text-muted">The curve shows whether progress is consistent or dependent on a few outlier trades.</p>
          <div className="mt-6">
            <SimpleLineChart data={summary.equityCurve} />
          </div>
        </div>

        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Behavior flags</p>
          <div className="mt-5 grid gap-4">
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Current win streak</p>
              <p className="mt-2 text-2xl font-semibold text-text">{summary.currentWinStreak}</p>
            </div>
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Current loss streak</p>
              <p className="mt-2 text-2xl font-semibold text-text">{summary.currentLossStreak}</p>
            </div>
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Best setup</p>
              <p className="mt-2 text-lg font-semibold text-text">{summary.bestSetup?.name ?? 'N/A'}</p>
              <p className="mt-1 text-sm text-text-muted">{summary.bestSetup ? formatCurrency(summary.bestSetup.netPnl) : 'Need more data'}</p>
            </div>
            <div className="rounded-2xl border border-border bg-black/10 p-4">
              <p className="text-sm text-text-muted">Worst timeframe</p>
              <p className="mt-2 text-lg font-semibold text-text">{summary.worstTimeframe?.name ?? 'N/A'}</p>
              <p className="mt-1 text-sm text-text-muted">{summary.worstTimeframe ? formatCurrency(summary.worstTimeframe.netPnl) : 'Need more data'}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">PnL by setup</p>
          <div className="mt-6">
            <SimpleBarChart data={summary.pnlBySetup} />
          </div>
        </div>
        <div className="panel p-6">
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Confidence vs average PnL</p>
          <div className="mt-6">
            <SimpleBarChart data={summary.confidenceVsPnl} />
          </div>
        </div>
      </section>

      <section className="panel p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Rule-based insights</p>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {insights.map((insight) => (
            <article key={insight.id} className="rounded-2xl border border-border bg-black/10 p-5">
              <p className="text-sm font-medium text-text">{insight.title}</p>
              <p className="mt-3 text-base leading-7 text-text">{insight.finding}</p>
              <p className="mt-3 text-sm text-text-muted">{insight.evidence}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}