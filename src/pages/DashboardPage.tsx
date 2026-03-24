import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EmptyState } from '../components/EmptyState'
import { TradeFiltersPanel } from '../components/trade/TradeFiltersPanel'
import { AiCompanionPanel } from '../components/ui/AiCompanionPanel'
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { cn, formatCurrency, formatPercent, formatSignedCurrency } from '../lib/utils'
import { buildDashboardSummary, buildInsights } from '../services/analytics'
import type { GroupPerformance, SeriesDatum } from '../types/trade'

const breakdownTabs = [
  { id: 'setup', label: 'Setup' },
  { id: 'symbol', label: 'Symbol' },
  { id: 'timeframe', label: 'Timeframe' },
  { id: 'weekday', label: 'Weekday' },
  { id: 'timeOfDay', label: 'Time of Day' },
] as const

type BreakdownTabId = (typeof breakdownTabs)[number]['id']

function formatFactor(value: number | null) {
  return value === null ? 'N/A' : value.toFixed(2)
}

function formatCompactDate(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${value}T00:00:00`))
}

function buildSparklineData(data: SeriesDatum[]) {
  return data.slice(-7).map((entry) => ({ label: entry.label, value: entry.value }))
}

function DashboardShellTitle() {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">Pulse Journal</p>
        <h2 className="mt-2 text-2xl font-semibold tracking-tight text-text md:text-[2rem]">Trading performance system</h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-text-muted">
          Review execution, isolate edge, and surface mistakes before they repeat.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/trades/new"
          className="rounded-2xl bg-accent px-4 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
        >
          Add trade
        </Link>
        <Link
          to="/trades"
          className="rounded-2xl border border-border bg-black/10 px-4 py-2.5 text-sm text-text-muted transition hover:border-border-strong hover:text-text"
        >
          Open journal
        </Link>
      </div>
    </div>
  )
}

function SummaryCard({
  label,
  value,
  helper,
  accent,
  children,
}: {
  label: string
  value: string
  helper?: string
  accent?: ReactNode
  children?: ReactNode
}) {
  return (
    <article className="panel rounded-[1.4rem] border-0 bg-surface-strong/95 p-5 shadow-[0_18px_48px_rgba(0,0,0,0.28)]">
      <div className="flex items-start justify-between gap-3">
        <span className="text-sm font-medium text-text-muted">{label}</span>
        {accent}
      </div>
      <div className="mt-3">
        <p className="font-mono text-[1.8rem] font-semibold tracking-tight text-text sm:text-[2.1rem]">{value}</p>
        {helper ? <p className="mt-1 text-xs uppercase tracking-[0.14em] text-text-muted">{helper}</p> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </article>
  )
}

function FocusPanel({ title, finding, evidence }: { title: string; finding: string; evidence: string }) {
  return (
    <section className="overflow-hidden rounded-[1.2rem] border border-warning/20 border-l-4 border-l-warning bg-warning/6 px-4 py-4 shadow-[0_14px_36px_rgba(0,0,0,0.18)] sm:px-5">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full bg-warning" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[0.26em] text-text-muted">Focus Area</p>
          <p className="mt-2 text-sm leading-7 text-text">
            <span className="font-medium text-text">{title}.</span> {finding}
          </p>
          <p className="mt-2 text-xs leading-6 text-text-muted">{evidence}</p>
        </div>
      </div>
    </section>
  )
}

function ChartCard({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-3', className)}>
      <h3 className="px-1 text-[11px] font-medium uppercase tracking-[0.24em] text-text-muted">{title}</h3>
      <div className="panel rounded-[1.4rem] border-0 bg-surface-strong/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
        {children}
      </div>
    </section>
  )
}

function CompactMetric({ label, value, tone = 'default', helper }: { label: string; value: string; tone?: 'default' | 'positive' | 'negative' | 'warning'; helper?: string }) {
  const toneClassName =
    tone === 'positive'
      ? 'text-positive'
      : tone === 'negative'
        ? 'text-negative'
        : tone === 'warning'
          ? 'text-warning'
          : 'text-text'

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-text-muted">{label}</span>
      <div className={cn('font-mono text-lg font-bold', toneClassName)}>{value}</div>
      {helper ? <span className="text-[10px] text-text-muted">{helper}</span> : null}
    </div>
  )
}

export function DashboardPage() {
  const [isBehaviorOpen, setIsBehaviorOpen] = useState(true)
  const [activeBreakdownTab, setActiveBreakdownTab] = useState<BreakdownTabId>('setup')
  const { trades, filteredTrades, loading, error, scopeDescription } = useTradeWorkspace()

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
        description="The dashboard becomes useful as soon as the journal has real executions to measure. Start with one trade and the analytics will build from there."
        actionLabel="Add trade"
        actionHref="/trades/new"
      />
    )
  }

  const summary = buildDashboardSummary(filteredTrades)
  const insights = buildInsights(filteredTrades)
  const focusInsight = insights.find((insight) => insight.tone === 'negative') ?? insights[0] ?? null
  const last7Days = summary.recentPeriods[0]
  const recentSparkline = buildSparklineData(summary.equityCurve)

  const followedPlan = summary.performanceByFollowedPlan.find((group) => group.name === 'Followed plan')
  const brokePlan = summary.performanceByFollowedPlan.find((group) => group.name === 'Broke plan')
  const followedPlanRate = followedPlan ? (followedPlan.trades / Math.max(summary.totalTrades, 1)) * 100 : 0
  const currentStreakLabel =
    summary.currentStreak.label === 'Wins'
      ? `${summary.currentStreak.count}W`
      : summary.currentStreak.label === 'Losses'
        ? `${summary.currentStreak.count}L`
        : `${summary.currentStreak.count}B`

  const breakdownRows = {
    setup: summary.performanceBySetup.slice(0, 8),
    symbol: summary.performanceBySymbol.slice(0, 8),
    timeframe: summary.performanceByTimeframe.slice(0, 8),
    weekday: summary.performanceByDay.slice(0, 8),
    timeOfDay: summary.performanceByTimeOfDay.slice(0, 8),
  } satisfies Record<BreakdownTabId, GroupPerformance[]>

  return (
    <div className="mx-auto w-full max-w-[96rem] space-y-6 pb-28 2xl:max-w-[104rem] 2xl:pb-12">
      <DashboardShellTitle />

      <TradeFiltersPanel showSearch={false} />

      {filteredTrades.length === 0 ? (
        <div className="panel p-8 text-center">
          <p className="text-sm text-text-muted">No trades match the current filter scope.</p>
          <p className="mt-2 text-xs uppercase tracking-[0.18em] text-text-muted">{scopeDescription}</p>
        </div>
      ) : (
        <>
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              label="Net PnL"
              value={formatCurrency(summary.totalNetPnl)}
              helper={scopeDescription}
              accent={
                <span className={cn('rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em]', last7Days.netPnl >= 0 ? 'bg-positive/15 text-positive' : 'bg-negative/15 text-negative')}>
                  7D {formatSignedCurrency(last7Days.netPnl)}
                </span>
              }
            >
              <div className="h-10 w-full opacity-70">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={recentSparkline}>
                    <Area type="monotone" dataKey="value" stroke="#44d4a0" fill="rgba(68,212,160,0.18)" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SummaryCard>

            <SummaryCard label="Win Rate" value={formatPercent(summary.winRate)}>
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-text-muted">Clean, fast read of execution quality in the active scope.</p>
                <div
                  className="relative h-12 w-12 shrink-0 rounded-full"
                  style={{ background: `conic-gradient(#44d4a0 ${summary.winRate}%, rgba(136,173,205,0.18) 0)` }}
                >
                  <div className="absolute inset-[4px] rounded-full bg-surface-strong" />
                </div>
              </div>
            </SummaryCard>

            <SummaryCard label="Profit Factor" value={formatFactor(summary.profitFactor)} helper="Above 1.50 is healthy">
              <p className="text-xs text-text-muted">Gross profit divided by gross loss.</p>
            </SummaryCard>

            <SummaryCard label="Total Trades" value={String(summary.totalTrades)} helper="This period">
              <p className="text-xs text-text-muted">Sample size for the current filter scope.</p>
            </SummaryCard>
          </section>

          {focusInsight ? (
            <FocusPanel title={focusInsight.title} finding={focusInsight.finding} evidence={focusInsight.evidence} />
          ) : null}

          <div className="grid gap-6 xl:grid-cols-12">
            <ChartCard title="Equity Curve" className="xl:col-span-8">
              <div className="h-[260px] sm:h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={summary.equityCurve} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="dashboard-equity" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#44d4a0" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#44d4a0" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(136,173,205,0.12)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8ea3b6' }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8ea3b6' }} tickFormatter={(value) => `$${value}`} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgba(6, 16, 24, 0.96)',
                        borderColor: 'rgba(136,173,205,0.2)',
                        borderRadius: '12px',
                        color: '#ebf2f8',
                      }}
                    />
                    <Area type="monotone" dataKey="value" stroke="#44d4a0" strokeWidth={3} fill="url(#dashboard-equity)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Daily P&L" className="xl:col-span-4">
              <div className="h-[260px] sm:h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.pnlByDay} margin={{ top: 10, right: 0, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(136,173,205,0.12)" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#8ea3b6' }} dy={10} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#8ea3b6' }} />
                    <Tooltip
                      cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                      contentStyle={{
                        backgroundColor: 'rgba(6, 16, 24, 0.96)',
                        borderColor: 'rgba(136,173,205,0.2)',
                        borderRadius: '12px',
                        color: '#ebf2f8',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {summary.pnlByDay.map((entry) => (
                        <Cell key={entry.label} fill={entry.value >= 0 ? '#44d4a0' : '#ff7c74'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>
          </div>

          <section className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.24em] text-text-muted">Behavior & Consistency</h3>
              <button
                type="button"
                onClick={() => setIsBehaviorOpen((current) => !current)}
                className="rounded-full border border-border bg-black/10 px-2.5 py-1 text-xs text-text-muted transition hover:border-border-strong hover:text-text"
              >
                {isBehaviorOpen ? 'Hide' : 'Show'}
              </button>
            </div>

            {isBehaviorOpen ? (
              <div className="space-y-4">
                <div className="grid gap-4 xl:grid-cols-3">
                  <div className="panel rounded-[1.4rem] border-0 bg-surface-strong/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
                    <div className="grid grid-cols-2 gap-4">
                      <CompactMetric label="Mistake Rate" value={formatPercent(summary.mistakeRate)} tone="warning" helper={`${summary.performanceByMistakeTag.reduce((sum, row) => sum + row.trades, 0)} tagged trades`} />
                      <CompactMetric label="Followed Plan" value={formatPercent(followedPlanRate)} tone="positive" />
                    </div>
                  </div>

                  <div className="panel rounded-[1.4rem] border-0 bg-surface-strong/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
                    <div className="grid grid-cols-2 gap-4">
                      <CompactMetric label="Avg Winner" value={formatSignedCurrency(summary.averageWinner)} tone="positive" />
                      <CompactMetric label="Avg Loser" value={formatSignedCurrency(summary.averageLoser)} tone="negative" />
                    </div>
                  </div>

                  <div className="panel rounded-[1.4rem] border-0 bg-surface-strong/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
                    <div className="grid grid-cols-2 gap-4">
                      <CompactMetric label="Expectancy" value={formatCurrency(summary.expectancy)} helper="Per trade" />
                      <CompactMetric
                        label="Streak"
                        value={currentStreakLabel}
                        tone={summary.currentStreak.label === 'Wins' ? 'positive' : summary.currentStreak.label === 'Losses' ? 'negative' : 'default'}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-[1.2rem] bg-surface-strong/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
                  <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:gap-6">
                    <div className="w-full text-xs font-medium uppercase tracking-[0.18em] text-text-muted xl:max-w-40">Plan Adherence Impact</div>
                    <div className="grid flex-1 gap-3 md:grid-cols-2">
                      <div className="relative overflow-hidden rounded-lg bg-positive/12 px-3 py-2.5">
                        <div className="absolute inset-y-0 left-0 bg-positive/18" style={{ width: `${Math.min(Math.max(followedPlanRate, 14), 100)}%` }} />
                        <p className="relative z-10 text-xs font-mono font-medium text-positive">
                          Followed: {followedPlan ? formatSignedCurrency(followedPlan.averagePnl) : 'N/A'} avg
                        </p>
                      </div>
                      <div className="relative overflow-hidden rounded-lg bg-negative/12 px-3 py-2.5">
                        <div className="absolute inset-y-0 left-0 bg-negative/18" style={{ width: `${Math.min(Math.max(100 - followedPlanRate, 14), 100)}%` }} />
                        <p className="relative z-10 text-xs font-mono font-medium text-negative">
                          Didn&apos;t: {brokePlan ? formatSignedCurrency(brokePlan.averagePnl) : 'N/A'} avg
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </section>

          <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <section className="space-y-3">
              <div className="overflow-hidden rounded-[1.4rem] border border-border/70 bg-surface-strong/95 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
                <div className="flex h-12 flex-wrap items-center gap-1 border-b border-border/80 px-4 py-2">
                  {breakdownTabs.map((tab) => {
                    const active = activeBreakdownTab === tab.id
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveBreakdownTab(tab.id)}
                        className={cn(
                          'rounded-md px-3 py-2 text-sm font-medium transition',
                          active ? 'bg-black/20 text-text shadow-[inset_0_-2px_0_0_#44d4a0]' : 'text-text-muted hover:bg-white/5 hover:text-text',
                        )}
                      >
                        {tab.label}
                      </button>
                    )
                  })}
                </div>
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-left text-sm">
                    <thead className="border-b border-border/80 bg-black/10 text-text-muted">
                      <tr>
                        <th className="h-10 px-4 text-xs font-medium">{breakdownTabs.find((tab) => tab.id === activeBreakdownTab)?.label}</th>
                        <th className="h-10 px-4 text-right text-xs font-medium">Trades</th>
                        <th className="h-10 px-4 text-right text-xs font-medium">Win Rate</th>
                        <th className="h-10 px-4 text-right text-xs font-medium">Avg PnL</th>
                        <th className="h-10 px-4 text-right text-xs font-medium pr-4">Net PnL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {breakdownRows[activeBreakdownTab].map((row, index) => (
                        <tr
                          key={row.name}
                          className="border-b border-border/60 transition-colors hover:bg-white/5"
                          style={{ backgroundColor: index % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)' }}
                        >
                          <td className="px-4 py-3 font-medium text-text">{row.name}</td>
                          <td className="px-4 py-3 text-right font-mono text-text">{row.trades}</td>
                          <td className="px-4 py-3 text-right font-mono text-text">
                            <span className={row.winRate >= 60 ? 'text-positive' : row.winRate >= 40 ? 'text-warning' : 'text-negative'}>
                              {formatPercent(row.winRate)}
                            </span>
                          </td>
                          <td className={cn('px-4 py-3 text-right font-mono', row.averagePnl >= 0 ? 'text-positive' : 'text-negative')}>
                            {formatSignedCurrency(row.averagePnl)}
                          </td>
                          <td className={cn('px-4 py-3 pr-4 text-right font-mono font-semibold', row.netPnl >= 0 ? 'text-positive' : 'text-negative')}>
                            {formatSignedCurrency(row.netPnl)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-[11px] font-medium uppercase tracking-[0.24em] text-text-muted">Recent Trades</h3>
                <Link to="/trades" className="text-xs text-text-muted transition hover:text-text">
                  View all
                </Link>
              </div>
              <div className="overflow-hidden rounded-[1.4rem] border border-border/70 bg-surface-strong/95 shadow-[0_18px_48px_rgba(0,0,0,0.24)]">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead className="border-b border-border/80 bg-black/10 text-text-muted">
                    <tr>
                      <th className="h-10 px-4 text-xs font-medium">Date/Symbol</th>
                      <th className="h-10 px-4 text-xs font-medium">Setup</th>
                      <th className="h-10 px-4 text-right text-xs font-medium pr-4">Net PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.recentTrades.slice(0, 6).map((trade) => (
                      <tr key={trade.id} className="border-b border-border/60 transition-colors hover:bg-white/5">
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-text">{trade.symbol}</span>
                            <span className="text-[10px] text-text-muted">{formatCompactDate(trade.trade_date)}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col items-start gap-1">
                            <span className="max-w-[10rem] truncate text-xs text-text">{trade.setup_type}</span>
                            <span className={cn('rounded-full border px-1.5 py-0.5 text-[9px] uppercase tracking-[0.14em]', trade.side === 'long' ? 'border-sky-500/30 text-sky-400' : 'border-warning/30 text-warning')}>
                              {trade.side}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 pr-4 text-right">
                          <div className="flex flex-col items-end gap-1">
                            <span className={cn('font-mono text-sm font-semibold', trade.net_pnl >= 0 ? 'text-positive' : 'text-negative')}>
                              {formatSignedCurrency(trade.net_pnl)}
                            </span>
                            <span className="text-[10px] text-text-muted">{trade.result === 'win' ? 'Win' : trade.result === 'loss' ? 'Loss' : 'Breakeven'}</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <div className="2xl:hidden">
            <AiCompanionPanel variant="compact" />
          </div>

          <AiCompanionPanel variant="compact" className="hidden 2xl:block 2xl:fixed 2xl:bottom-6 2xl:right-6 2xl:z-40 2xl:w-[21rem]" />
        </>
      )}
    </div>
  )
}
