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
import { useTradeWorkspace } from '../hooks/useTradeWorkspace'
import { cn, formatCurrency, formatPercent, formatSignedCurrency } from '../lib/utils'
import { buildDashboardSummary, buildInsights } from '../services/analytics'
import type {
  DatePreset,
  GroupPerformance,
  InsightCardData,
  SeriesDatum,
  TradeFilters,
  TradeRecord,
} from '../types/trade'

const datePresetOptions: Array<{ value: DatePreset; label: string }> = [
  { value: 'all', label: 'All time' },
  { value: '7d', label: 'Last 7D' },
  { value: '30d', label: 'Last 30D' },
  { value: 'thisMonth', label: 'This month' },
  { value: 'previousMonth', label: 'Prev month' },
  { value: 'custom', label: 'Custom' },
]

const breakdownTabs = [
  { id: 'setup', label: 'Setup' },
  { id: 'symbol', label: 'Symbol' },
  { id: 'timeframe', label: 'Timeframe' },
  { id: 'weekday', label: 'Weekday' },
  { id: 'timeOfDay', label: 'Time of day' },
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

function formatAxisCurrency(value: number) {
  const absolute = Math.abs(value)

  if (absolute >= 1000) {
    const compact = absolute >= 10000 ? (absolute / 1000).toFixed(0) : (absolute / 1000).toFixed(1)
    return `${value < 0 ? '-' : ''}$${compact}k`
  }

  return `${value < 0 ? '-' : ''}$${absolute.toFixed(0)}`
}

function formatTooltipCurrency(value: unknown, label: string) {
  return [formatCurrency(Number(value ?? 0)), label] as [string, string]
}

function buildSparklineData(data: SeriesDatum[]) {
  return data.slice(-10).map((entry) => ({ label: entry.label, value: entry.value }))
}

function findWorstGroup(groups: GroupPerformance[]) {
  return groups.length === 0 ? null : [...groups].sort((left, right) => left.netPnl - right.netPnl)[0]
}

function buildFocusArea(
  summary: ReturnType<typeof buildDashboardSummary>,
  insights: InsightCardData[],
  followedPlan: GroupPerformance | undefined,
  brokePlan: GroupPerformance | undefined,
) {
  const worstTimeOfDay = findWorstGroup(summary.performanceByTimeOfDay)
  const followDelta = followedPlan && brokePlan ? followedPlan.averagePnl - brokePlan.averagePnl : 0

  if (followedPlan && brokePlan && followDelta > 0) {
    return {
      title: 'Stop paying for broken process',
      summary: 'Trades marked outside plan are materially worse than trades you executed cleanly. Tighten process first before looking for a new strategy.',
      evidence: `Followed plan averages ${formatSignedCurrency(followedPlan.averagePnl)} per trade. Broken-plan trades average ${formatSignedCurrency(brokePlan.averagePnl)} per trade.`,
      action: 'Review every broken-plan trade before the next session and block the one trigger that repeats most often.',
    }
  }

  if (summary.mistakeRate >= 15) {
    return {
      title: 'Mistakes are too expensive to ignore',
      summary: 'Your mistake rate is high enough to distort the truth about your edge. Fix execution errors before changing setups.',
      evidence: `${formatPercent(summary.mistakeRate)} of trades are marked as mistakes in this scope.`,
      action: 'Tag the last three mistake trades, isolate the recurring error, and add one pre-trade rule to stop it.',
    }
  }

  if (worstTimeOfDay && worstTimeOfDay.netPnl < 0) {
    return {
      title: `Your weakest window is ${worstTimeOfDay.name.toLowerCase()}`,
      summary: 'Timing is hurting results more than volume. When one session block is negative, the fastest improvement is to trade that window more selectively.',
      evidence: `${worstTimeOfDay.name} has ${worstTimeOfDay.trades} trades for ${formatSignedCurrency(worstTimeOfDay.netPnl)} net.`,
      action: `Trade ${worstTimeOfDay.name.toLowerCase()} only when the setup matches your best-performing pattern.`,
    }
  }

  if (summary.worstSetup && summary.worstSetup.netPnl < 0) {
    return {
      title: `${summary.worstSetup.name} is leaking capital`,
      summary: 'You do not need more information right now. You need to stop overfeeding the setup that is producing the weakest returns.',
      evidence: `${summary.worstSetup.trades} trades for ${formatSignedCurrency(summary.worstSetup.netPnl)} net, with ${formatPercent(summary.worstSetup.winRate)} win rate.`,
      action: `Reduce size or pause ${summary.worstSetup.name} until you can define a higher-quality entry condition.`,
    }
  }

  const firstInsight = insights[0]

  return {
    title: firstInsight?.title ?? 'Execution is stable enough to study deeper',
    summary:
      firstInsight?.finding ??
      'Your current scope does not show a single critical leak. Use the breakdown below to press your strongest edge harder.',
    evidence:
      firstInsight?.evidence ??
      `Expectancy is ${formatSignedCurrency(summary.expectancy)} per trade across ${summary.totalTrades} trades.`,
    action: summary.bestSetup
      ? `Lean on ${summary.bestSetup.name}, your best setup in this scope, and keep size disciplined while sample size grows.`
      : 'Keep collecting clean trades so the dashboard can separate signal from noise.',
  }
}

function FilterButton({ active, children, onClick }: { active: boolean; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full px-3.5 py-2 text-xs font-medium transition',
        active
          ? 'bg-accent text-black shadow-[0_12px_24px_rgba(183,192,203,0.18)]'
          : 'border border-border bg-black/10 text-text-muted hover:border-border-strong hover:text-text',
      )}
    >
      {children}
    </button>
  )
}

function DashboardControlBar({
  filters,
  setFilter,
  setFilters,
  resetFilters,
  filterOptions,
  filteredCount,
  activeFilterLabels,
}: {
  filters: TradeFilters
  setFilter: <K extends keyof TradeFilters>(field: K, value: TradeFilters[K]) => void
  setFilters: React.Dispatch<React.SetStateAction<TradeFilters>>
  resetFilters: () => void
  filterOptions: {
    symbols: string[]
    setups: string[]
    timeframes: string[]
    marketConditions: string[]
    tags: string[]
    mistakeTags: string[]
  }
  filteredCount: number
  activeFilterLabels: string[]
}) {
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const isCustomDateRange = filters.datePreset === 'custom'

  function handlePresetChange(nextPreset: DatePreset) {
    setFilters((current) => ({
      ...current,
      datePreset: nextPreset,
      startDate: nextPreset === 'custom' ? current.startDate : '',
      endDate: nextPreset === 'custom' ? current.endDate : '',
    }))
  }

  return (
    <section className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
        <div className="flex flex-wrap items-center gap-2">
            {datePresetOptions.map((preset) => (
              <FilterButton
                key={preset.value}
                active={filters.datePreset === preset.value}
                onClick={() => handlePresetChange(preset.value)}
              >
                {preset.label}
              </FilterButton>
            ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            className="form-control h-11 min-w-[10rem] rounded-xl px-3 py-2 text-sm"
            value={filters.symbol}
            onChange={(event) => setFilter('symbol', event.target.value)}
            title="Filter dashboard by symbol"
          >
            <option value="">Symbol: All</option>
            {filterOptions.symbols.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select
            className="form-control h-11 min-w-[10rem] rounded-xl px-3 py-2 text-sm"
            value={filters.result}
            onChange={(event) => setFilter('result', event.target.value as TradeFilters['result'])}
            title="Filter dashboard by result"
          >
            <option value="all">Result: All</option>
            <option value="win">Wins</option>
            <option value="loss">Losses</option>
            <option value="breakeven">Breakeven</option>
          </select>

          <select
            className="form-control h-11 min-w-[10rem] rounded-xl px-3 py-2 text-sm"
            value={filters.setupType}
            onChange={(event) => setFilter('setupType', event.target.value)}
            title="Filter dashboard by setup"
          >
            <option value="">Setup: All</option>
            {filterOptions.setups.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((current) => !current)}
            className="rounded-xl border border-border bg-black/10 px-4 py-2 text-sm text-text-muted transition hover:border-border-strong hover:text-text"
          >
            {showAdvancedFilters ? 'Hide deeper filters' : 'More filters'}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="rounded-xl border border-border bg-black/10 px-3 py-2 text-right text-sm text-text-muted">
          <p className="text-text">{filteredCount}</p>
          <p className="text-[10px] uppercase tracking-[0.18em]">Trades</p>
        </div>
        <button
          type="button"
          onClick={resetFilters}
          className="rounded-xl border border-border bg-black/10 px-4 py-2 text-sm text-text-muted transition hover:border-border-strong hover:text-text"
        >
          Reset
        </button>
        <Link
          to="/trades/new"
          className="rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-black transition hover:opacity-90"
        >
          Add Trade
        </Link>
      </div>

      {isCustomDateRange ? (
        <div className="grid gap-3 md:grid-cols-2 xl:col-span-full">
          <input
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            type="date"
            value={filters.startDate}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                datePreset: 'custom',
                startDate: event.target.value,
              }))
            }
          />
          <input
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            type="date"
            value={filters.endDate}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                datePreset: 'custom',
                endDate: event.target.value,
              }))
            }
          />
        </div>
      ) : null}

      {showAdvancedFilters ? (
        <div className="grid gap-3 rounded-[1.2rem] border border-border/80 bg-surface-strong/95 p-4 md:grid-cols-2 xl:grid-cols-4">
          <input
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            placeholder="Search notes, tags, symbols"
            value={filters.search}
            onChange={(event) => setFilter('search', event.target.value)}
          />

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.timeframe}
            onChange={(event) => setFilter('timeframe', event.target.value)}
          >
            <option value="">All timeframes</option>
            {filterOptions.timeframes.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.side}
            onChange={(event) => setFilter('side', event.target.value as TradeFilters['side'])}
          >
            <option value="all">All sides</option>
            <option value="long">Long</option>
            <option value="short">Short</option>
          </select>

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.followedPlan}
            onChange={(event) => setFilter('followedPlan', event.target.value as TradeFilters['followedPlan'])}
          >
            <option value="all">All plan status</option>
            <option value="followed">Followed plan</option>
            <option value="broken">Broke plan</option>
          </select>

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.mistakeMode}
            onChange={(event) => setFilter('mistakeMode', event.target.value as TradeFilters['mistakeMode'])}
          >
            <option value="all">All trades</option>
            <option value="mistake">Mistakes only</option>
            <option value="clean">Clean only</option>
          </select>

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.marketCondition}
            onChange={(event) => setFilter('marketCondition', event.target.value)}
          >
            <option value="">All market conditions</option>
            {filterOptions.marketConditions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.tag}
            onChange={(event) => setFilter('tag', event.target.value)}
          >
            <option value="">All tags</option>
            {filterOptions.tags.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>

          <select
            className="form-control h-11 rounded-xl px-3 py-2 text-sm"
            value={filters.mistakeTag}
            onChange={(event) => setFilter('mistakeTag', event.target.value)}
          >
            <option value="">All mistake tags</option>
            {filterOptions.mistakeTags.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {activeFilterLabels.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {activeFilterLabels.slice(0, 6).map((label) => (
            <span key={label} className="pill">
              {label}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  )
}

function MetricFrame({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <article
      className={cn(
        'rounded-[1.6rem] border border-border/80 bg-surface-strong/95 p-5 shadow-[0_18px_48px_rgba(0,0,0,0.24)] transition hover:border-border-strong',
        className,
      )}
    >
      {children}
    </article>
  )
}

function HeroMetricCard({
  title,
  value,
  helper,
  trendLabel,
  sparkline,
}: {
  title: string
  value: string
  helper: string
  trendLabel: string
  sparkline: SeriesDatum[]
}) {
  return (
    <MetricFrame className="relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-text-muted">{title}</p>
          <p className="mt-4 font-mono text-[2.4rem] font-semibold tracking-[-0.04em] text-text sm:text-[3.3rem]">
            {value}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-positive/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-positive">
              {trendLabel}
            </span>
            <span className="text-xs uppercase tracking-[0.18em] text-text-muted">{helper}</span>
          </div>
        </div>
      </div>

      <div className="mt-5 h-16 w-full opacity-85">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={sparkline}>
            <defs>
              <linearGradient id="hero-pnl-spark" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--chart-primary)" stopOpacity={0.18} />
                <stop offset="95%" stopColor="var(--chart-primary)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="value" stroke="var(--chart-primary)" fill="url(#hero-pnl-spark)" strokeWidth={2.5} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </MetricFrame>
  )
}

function StatCard({
  title,
  value,
  helper,
  accent,
}: {
  title: string
  value: string
  helper: string
  accent?: ReactNode
}) {
  return (
    <MetricFrame>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-text-muted">{title}</p>
        {accent}
      </div>
      <p className="mt-7 font-mono text-[2rem] font-semibold tracking-[-0.04em] text-text">{value}</p>
      <p className="mt-2 text-xs leading-5 text-text-muted">{helper}</p>
    </MetricFrame>
  )
}

function FocusAreaCard({
  title,
  summary,
  evidence,
  action,
}: {
  title: string
  summary: string
  evidence: string
  action: string
}) {
  return (
    <section className="overflow-hidden rounded-[1.35rem] border border-border/80 border-l-4 border-l-accent bg-[rgba(28,32,38,0.94)] shadow-[0_22px_60px_rgba(0,0,0,0.22)]">
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-accent">Focus Area</p>
          <p className="mt-2 text-base font-semibold text-text">{title}</p>
          <p className="mt-2 text-sm leading-7 text-text">
            {summary} <span className="text-text-muted">{evidence}</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <p className="max-w-sm text-sm leading-6 text-text-muted">{action}</p>
          <Link
            to="/insights"
            className="text-sm font-medium text-accent transition hover:text-text"
          >
            See breakdown
          </Link>
        </div>
      </div>
    </section>
  )
}

function SectionFrame({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-text-muted">{title}</h3>
          {subtitle ? <p className="mt-1 text-xs text-text-muted">{subtitle}</p> : null}
        </div>
        {actions}
      </div>
      <div className="rounded-[1.6rem] border border-border/80 bg-surface-strong/95 p-4 shadow-[0_18px_48px_rgba(0,0,0,0.24)] sm:p-5">
        {children}
      </div>
    </section>
  )
}

function BehaviorMetric({
  label,
  value,
  helper,
  tone = 'default',
}: {
  label: string
  value: string
  helper?: string
  tone?: 'default' | 'positive' | 'negative' | 'warning'
}) {
  const toneClassName =
    tone === 'positive'
      ? 'text-positive'
      : tone === 'negative'
        ? 'text-negative'
        : tone === 'warning'
          ? 'text-warning'
          : 'text-text'

  return (
    <div className="rounded-[1.2rem] border border-border/70 bg-black/10 p-4 transition hover:border-border-strong">
      <p className="text-xs font-medium text-text-muted">{label}</p>
      <p className={cn('mt-3 font-mono text-2xl font-semibold', toneClassName)}>{value}</p>
      {helper ? <p className="mt-2 text-xs leading-5 text-text-muted">{helper}</p> : null}
    </div>
  )
}

function PerformanceBreakdownTable({
  activeTab,
  setActiveTab,
  rows,
  expanded,
  onToggleExpanded,
}: {
  activeTab: BreakdownTabId
  setActiveTab: (tab: BreakdownTabId) => void
  rows: Record<BreakdownTabId, GroupPerformance[]>
  expanded: boolean
  onToggleExpanded: () => void
}) {
  const activeRows = expanded ? rows[activeTab] : rows[activeTab].slice(0, 5)

  return (
    <SectionFrame
      title="Performance Breakdown"
      subtitle="Detailed grouping stays below the fold so signal wins first attention."
      actions={
        <button
          type="button"
          onClick={onToggleExpanded}
          className="text-xs uppercase tracking-[0.18em] text-text-muted transition hover:text-text"
        >
          {expanded ? 'Show less' : 'Expand'}
        </button>
      }
    >
      <div className="flex flex-wrap gap-2 border-b border-border/80 pb-4">
        {breakdownTabs.map((tab) => {
          const active = tab.id === activeTab

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-medium transition',
                active
                  ? 'bg-accent text-black'
                  : 'border border-border bg-black/10 text-text-muted hover:border-border-strong hover:text-text',
              )}
            >
              {tab.label}
            </button>
          )
        })}
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-border/80 text-text-muted">
            <tr>
              <th className="pb-3 pr-4 text-xs font-medium">{breakdownTabs.find((tab) => tab.id === activeTab)?.label}</th>
              <th className="pb-3 px-4 text-right text-xs font-medium">Trades</th>
              <th className="pb-3 px-4 text-right text-xs font-medium">Win rate</th>
              <th className="pb-3 px-4 text-right text-xs font-medium">Avg PnL</th>
              <th className="pb-3 pl-4 text-right text-xs font-medium">Net PnL</th>
            </tr>
          </thead>
          <tbody>
            {activeRows.map((row) => (
              <tr key={row.name} className="border-b border-border/50 transition hover:bg-white/[0.03]">
                <td className="py-3 pr-4 text-text">{row.name}</td>
                <td className="px-4 py-3 text-right font-mono text-text">{row.trades}</td>
                <td className="px-4 py-3 text-right font-mono">
                  <span className={row.winRate >= 60 ? 'text-positive' : row.winRate >= 45 ? 'text-text-muted' : 'text-negative'}>
                    {formatPercent(row.winRate)}
                  </span>
                </td>
                <td className={cn('px-4 py-3 text-right font-mono', row.averagePnl >= 0 ? 'text-positive' : 'text-negative')}>
                  {formatSignedCurrency(row.averagePnl)}
                </td>
                <td className={cn('pl-4 py-3 text-right font-mono font-semibold', row.netPnl >= 0 ? 'text-positive' : 'text-negative')}>
                  {formatSignedCurrency(row.netPnl)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </SectionFrame>
  )
}

function RecentTradesList({
  trades,
  expanded,
  onToggleExpanded,
}: {
  trades: TradeRecord[]
  expanded: boolean
  onToggleExpanded: () => void
}) {
  const visibleTrades = expanded ? trades.slice(0, 10) : trades.slice(0, 5)

  return (
    <SectionFrame
      title="Recent Trades"
      subtitle="Recent executions for quick review, without letting the log take over the page."
      actions={
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleExpanded}
            className="text-xs uppercase tracking-[0.18em] text-text-muted transition hover:text-text"
          >
            {expanded ? 'Show less' : 'Expand'}
          </button>
          <Link to="/trades" className="text-xs uppercase tracking-[0.18em] text-text-muted transition hover:text-text">
            View all
          </Link>
        </div>
      }
    >
      <div className="space-y-3">
        {visibleTrades.map((trade) => (
          <article
            key={trade.id}
            className="grid gap-3 rounded-[1.2rem] border border-border/70 bg-black/10 p-4 transition hover:border-border-strong sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.2fr)_auto] sm:items-center"
          >
            <div>
              <p className="text-sm font-semibold text-text">{trade.symbol}</p>
              <p className="mt-1 text-xs text-text-muted">{formatCompactDate(trade.trade_date)}</p>
            </div>

            <div>
              <p className="text-sm text-text">{trade.setup_type}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-text-muted">
                  {trade.side}
                </span>
                <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-text-muted">
                  {trade.result}
                </span>
              </div>
            </div>

            <div className="text-left sm:text-right">
              <p className={cn('font-mono text-lg font-semibold', trade.net_pnl >= 0 ? 'text-positive' : 'text-negative')}>
                {formatSignedCurrency(trade.net_pnl)}
              </p>
              <p className="mt-1 text-[11px] uppercase tracking-[0.16em] text-text-muted">Net PnL</p>
            </div>
          </article>
        ))}
      </div>
    </SectionFrame>
  )
}

export function DashboardPage() {
  const [activeBreakdownTab, setActiveBreakdownTab] = useState<BreakdownTabId>('setup')
  const [isBreakdownExpanded, setIsBreakdownExpanded] = useState(false)
  const [areRecentTradesExpanded, setAreRecentTradesExpanded] = useState(false)
  const {
    trades,
    filteredTrades,
    loading,
    error,
    filters,
    setFilter,
    setFilters,
    resetFilters,
    filterOptions,
    activeFilterLabels,
  } = useTradeWorkspace()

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

  if (filteredTrades.length === 0) {
    return (
      <div className="w-full space-y-5 pb-12">
        <DashboardControlBar
          filters={filters}
          setFilter={setFilter}
          setFilters={setFilters}
          resetFilters={resetFilters}
          filterOptions={filterOptions}
          filteredCount={filteredTrades.length}
          activeFilterLabels={activeFilterLabels}
        />
        <div className="panel p-8 text-center">
          <p className="text-sm text-text-muted">No trades match the current filter scope.</p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 rounded-2xl border border-border px-4 py-2 text-sm text-text transition hover:border-border-strong hover:bg-white/5"
          >
            Reset filters
          </button>
        </div>
      </div>
    )
  }

  const summary = buildDashboardSummary(filteredTrades)
  const insights = buildInsights(filteredTrades)
  const last7Days = summary.recentPeriods[0]
  const recentSparkline = buildSparklineData(summary.equityCurve)
  const followedPlan = summary.performanceByFollowedPlan.find((group) => group.name === 'Followed plan')
  const brokePlan = summary.performanceByFollowedPlan.find((group) => group.name === 'Broke plan')
  const followedPlanRate = followedPlan ? (followedPlan.trades / Math.max(summary.totalTrades, 1)) * 100 : 0
  const focusArea = buildFocusArea(summary, insights, followedPlan, brokePlan)
  const breakdownRows = {
    setup: summary.performanceBySetup.slice(0, 10),
    symbol: summary.performanceBySymbol.slice(0, 10),
    timeframe: summary.performanceByTimeframe.slice(0, 10),
    weekday: summary.performanceByDay.slice(0, 10),
    timeOfDay: summary.performanceByTimeOfDay.slice(0, 10),
  } satisfies Record<BreakdownTabId, GroupPerformance[]>

  return (
    <div className="w-full space-y-5 pb-12">
      <DashboardControlBar
        filters={filters}
        setFilter={setFilter}
        setFilters={setFilters}
        resetFilters={resetFilters}
        filterOptions={filterOptions}
        filteredCount={filteredTrades.length}
        activeFilterLabels={activeFilterLabels}
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <HeroMetricCard
          title="Net PnL"
          value={formatCurrency(summary.totalNetPnl)}
          helper={`${summary.totalTrades} trades in current scope`}
          trendLabel={`${last7Days.label} ${formatSignedCurrency(last7Days.netPnl)}`}
          sparkline={recentSparkline}
        />

        <StatCard
          title="Win Rate"
          value={formatPercent(summary.winRate)}
          helper="Fast read of execution quality in this scope."
          accent={
            <div
              className="relative h-12 w-12 rounded-full"
              style={{ background: `conic-gradient(var(--chart-primary) ${summary.winRate}%, rgba(165,175,189,0.18) 0)` }}
              title="Win rate"
            >
              <div className="absolute inset-[4px] rounded-full bg-surface-strong" />
            </div>
          }
        />

        <StatCard
          title="Profit Factor"
          value={formatFactor(summary.profitFactor)}
          helper="Above 1.50 usually signals a healthy edge."
        />

        <StatCard
          title="Total Trades"
          value={String(summary.totalTrades)}
          helper="Enough sample to judge what is real and what is noise."
        />
      </section>

      <FocusAreaCard
        title={focusArea.title}
        summary={focusArea.summary}
        evidence={focusArea.evidence}
        action={focusArea.action}
      />

      <div className="grid gap-6 xl:grid-cols-12">
        <SectionFrame title="Equity Curve" subtitle="Primary view of how your account behaved over the selected scope." className="xl:col-span-8">
          <div className="h-[280px] sm:h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.equityCurve} margin={{ top: 10, right: 10, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashboard-equity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-primary)" stopOpacity={0.24} />
                    <stop offset="95%" stopColor="var(--chart-primary)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(136,173,205,0.12)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8ea3b6' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#8ea3b6' }} tickFormatter={formatAxisCurrency} />
                <Tooltip
                  formatter={(value) => formatTooltipCurrency(value, 'Equity')}
                  contentStyle={{
                    backgroundColor: 'rgba(6, 16, 24, 0.96)',
                    borderColor: 'rgba(136,173,205,0.2)',
                    borderRadius: '12px',
                    color: '#ebf2f8',
                  }}
                />
                <Area type="monotone" dataKey="value" stroke="var(--chart-primary)" strokeWidth={3} fill="url(#dashboard-equity)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionFrame>

        <SectionFrame title="Daily PnL" subtitle="Secondary context to spot volatility and red clusters." className="xl:col-span-4">
          <div className="h-[280px] sm:h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.pnlByDay} margin={{ top: 10, right: 0, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(136,173,205,0.12)" />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#8ea3b6' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#8ea3b6' }} tickFormatter={formatAxisCurrency} />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  formatter={(value) => formatTooltipCurrency(value, 'Net PnL')}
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
                    <Cell key={entry.label} fill={entry.value >= 0 ? '#44d4a0' : '#ff6262'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionFrame>
      </div>

      <SectionFrame title="Behavior & Consistency" subtitle="This is where process quality shows up, separated from headline performance.">
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          <BehaviorMetric
            label="Mistake Rate"
            value={formatPercent(summary.mistakeRate)}
            helper="High mistake rate means the PnL is less trustworthy."
            tone="warning"
          />
          <BehaviorMetric
            label="Followed Plan"
            value={formatPercent(followedPlanRate)}
            helper="Share of trades you marked as executed within plan."
            tone="positive"
          />
          <BehaviorMetric
            label="Avg Winner / Loser"
            value={`${formatSignedCurrency(summary.averageWinner)} / ${formatSignedCurrency(summary.averageLoser)}`}
            helper="Keeps reward and damage visible in one glance."
          />
          <BehaviorMetric
            label="Expectancy"
            value={formatSignedCurrency(summary.expectancy)}
            helper="Average value created per trade."
            tone={summary.expectancy >= 0 ? 'positive' : 'negative'}
          />
        </div>

        <div className="mt-4 rounded-[1.2rem] border border-border/70 bg-black/10 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-text-muted">Plan Adherence Impact</p>
              <p className="mt-2 text-sm leading-6 text-text">
                Clean trades should outperform broken-process trades. If they do not, your tagging or your plan definition needs review.
              </p>
            </div>
            <div className="grid gap-1 text-left lg:text-right">
              <p className="text-sm text-positive">
                Followed plan: {followedPlan ? formatSignedCurrency(followedPlan.averagePnl) : 'N/A'} avg
              </p>
              <p className="text-sm text-negative">
                Broke plan: {brokePlan ? formatSignedCurrency(brokePlan.averagePnl) : 'N/A'} avg
              </p>
            </div>
          </div>

          <div className="mt-4 h-4 overflow-hidden rounded-full bg-black/25">
            <div className="flex h-full w-full">
              <div
                className="flex items-center justify-center bg-positive/70 text-[10px] font-semibold tracking-[0.14em] text-black"
                style={{ width: `${Math.max(followedPlanRate, 8)}%` }}
                title="Share of trades marked as followed plan"
              >
                {followedPlanRate >= 16 ? 'FOLLOWED' : ''}
              </div>
              <div
                className="flex items-center justify-center bg-negative/65 text-[10px] font-semibold tracking-[0.14em] text-white"
                style={{ width: `${Math.max(100 - followedPlanRate, 8)}%` }}
                title="Share of trades marked as broke plan"
              >
                {100 - followedPlanRate >= 16 ? 'BROKE PLAN' : ''}
              </div>
            </div>
          </div>
        </div>
      </SectionFrame>

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <PerformanceBreakdownTable
          activeTab={activeBreakdownTab}
          setActiveTab={setActiveBreakdownTab}
          rows={breakdownRows}
          expanded={isBreakdownExpanded}
          onToggleExpanded={() => setIsBreakdownExpanded((current) => !current)}
        />

        <RecentTradesList
          trades={summary.recentTrades}
          expanded={areRecentTradesExpanded}
          onToggleExpanded={() => setAreRecentTradesExpanded((current) => !current)}
        />
      </div>
    </div>
  )
}
