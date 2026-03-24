import { defaultTradeFilters } from '../constants/trading'
import {
  buildPreviewTrade,
  deriveTradeFields,
  round,
  safeNumber,
  sanitizeTradeInput,
} from '../lib/tradeCalculations'
import type {
  DashboardSummary,
  FilterScopeSummary,
  GroupPerformance,
  InsightCardData,
  MistakeSummary,
  PeriodPerformance,
  TradeFilters,
  TradeRecord,
  TradeSide,
  TradeSort,
  TradeResult,
} from '../types/trade'

const weekdayOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const timeOfDayOrder = ['Morning', 'Midday', 'Afternoon', 'Overnight', 'Unspecified']
const followedPlanOrder = ['Followed plan', 'Broke plan']
const sideOrder = ['long', 'short']
const confidenceOrder = Array.from({ length: 10 }, (_, index) => String(index + 1))

function toDate(value: string) {
  return new Date(`${value}T00:00:00`)
}

function toExecutionDate(trade: Pick<TradeRecord, 'trade_date' | 'trade_time'>) {
  const time = trade.trade_time ? `${trade.trade_time}:00` : '12:00:00'
  return new Date(`${trade.trade_date}T${time}`)
}

function startOfWeek(date: Date) {
  const copy = new Date(date)
  const day = copy.getDay()
  const offset = day === 0 ? 6 : day - 1
  copy.setDate(copy.getDate() - offset)
  copy.setHours(0, 0, 0, 0)
  return copy
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function endOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0)
}

function minusDays(date: Date, days: number) {
  const copy = new Date(date)
  copy.setDate(copy.getDate() - days)
  return copy
}

function toDateKey(date: Date) {
  return date.toISOString().slice(0, 10)
}

function formatDayOfWeek(value: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(toDate(value))
}

function formatTimeOfDay(value: string | null) {
  if (!value) {
    return 'Unspecified'
  }

  const [hoursText = '0', minutesText = '0'] = value.split(':')
  const totalMinutes = Number(hoursText) * 60 + Number(minutesText)

  if (totalMinutes < 11 * 60) {
    return 'Morning'
  }

  if (totalMinutes < 14 * 60) {
    return 'Midday'
  }

  if (totalMinutes < 17 * 60) {
    return 'Afternoon'
  }

  return 'Overnight'
}

function compareGroupOrder(left: GroupPerformance, right: GroupPerformance, order?: string[]) {
  if (order) {
    const leftIndex = order.indexOf(left.name)
    const rightIndex = order.indexOf(right.name)

    if (leftIndex !== -1 || rightIndex !== -1) {
      if (leftIndex === -1) {
        return 1
      }
      if (rightIndex === -1) {
        return -1
      }
      return leftIndex - rightIndex
    }
  }

  if (right.netPnl !== left.netPnl) {
    return right.netPnl - left.netPnl
  }

  return left.name.localeCompare(right.name)
}

function compareTradeRecency(left: TradeRecord, right: TradeRecord) {
  const dateDifference =
    toExecutionDate(right).getTime() - toExecutionDate(left).getTime()

  if (dateDifference !== 0) {
    return dateDifference
  }

  return right.created_at.localeCompare(left.created_at)
}

function createEmptyGroup(name: string): GroupPerformance {
  return {
    name,
    trades: 0,
    netPnl: 0,
    grossPnl: 0,
    fees: 0,
    averagePnl: 0,
    averageWinner: 0,
    averageLoser: 0,
    largestWinner: 0,
    largestLoser: 0,
    winRate: 0,
    lossRate: 0,
    mistakeRate: 0,
    expectancy: 0,
    profitFactor: null,
    averageRiskReward: null,
    averageRMultiple: null,
  }
}

function buildPerformance(name: string, trades: TradeRecord[]): GroupPerformance {
  if (trades.length === 0) {
    return createEmptyGroup(name)
  }

  const winners = trades.filter((trade) => trade.result === 'win')
  const losers = trades.filter((trade) => trade.result === 'loss')
  const riskRewardValues = trades
    .map((trade) => trade.risk_reward_ratio)
    .filter((value): value is number => value !== null)
  const rMultipleValues = trades
    .map((trade) => trade.r_multiple)
    .filter((value): value is number => value !== null)
  const totalNetPnl = trades.reduce((sum, trade) => sum + trade.net_pnl, 0)
  const totalGrossPnl = trades.reduce((sum, trade) => sum + trade.gross_pnl, 0)
  const totalFees = trades.reduce((sum, trade) => sum + trade.fees, 0)
  const grossProfit = winners.reduce((sum, trade) => sum + trade.net_pnl, 0)
  const grossLoss = Math.abs(losers.reduce((sum, trade) => sum + trade.net_pnl, 0))

  return {
    name,
    trades: trades.length,
    netPnl: round(totalNetPnl),
    grossPnl: round(totalGrossPnl),
    fees: round(totalFees),
    averagePnl: round(totalNetPnl / trades.length),
    averageWinner:
      winners.length === 0
        ? 0
        : round(winners.reduce((sum, trade) => sum + trade.net_pnl, 0) / winners.length),
    averageLoser:
      losers.length === 0
        ? 0
        : round(losers.reduce((sum, trade) => sum + trade.net_pnl, 0) / losers.length),
    largestWinner:
      winners.length === 0 ? 0 : round(Math.max(...winners.map((trade) => trade.net_pnl))),
    largestLoser:
      losers.length === 0 ? 0 : round(Math.min(...losers.map((trade) => trade.net_pnl))),
    winRate: round((winners.length / trades.length) * 100, 1),
    lossRate: round((losers.length / trades.length) * 100, 1),
    mistakeRate: round((trades.filter((trade) => trade.mistake_flag).length / trades.length) * 100, 1),
    expectancy: round(totalNetPnl / trades.length),
    profitFactor: grossLoss === 0 ? null : round(grossProfit / grossLoss, 2),
    averageRiskReward:
      riskRewardValues.length === 0
        ? null
        : round(
            riskRewardValues.reduce((sum, value) => sum + value, 0) / riskRewardValues.length,
            2,
          ),
    averageRMultiple:
      rMultipleValues.length === 0
        ? null
        : round(
            rMultipleValues.reduce((sum, value) => sum + value, 0) / rMultipleValues.length,
            2,
          ),
  }
}

function groupTrades(
  trades: TradeRecord[],
  selector: (trade: TradeRecord) => string,
  minimumTrades = 1,
  order?: string[],
) {
  const groups = new Map<string, TradeRecord[]>()

  for (const trade of trades) {
    const key = selector(trade).trim() || 'Unspecified'
    const current = groups.get(key) ?? []
    current.push(trade)
    groups.set(key, current)
  }

  return Array.from(groups.entries())
    .map(([name, groupRows]) => buildPerformance(name, groupRows))
    .filter((group) => group.trades >= minimumTrades)
    .sort((left, right) => compareGroupOrder(left, right, order))
}

function groupTradesMany(
  trades: TradeRecord[],
  selector: (trade: TradeRecord) => string[],
  minimumTrades = 1,
  order?: string[],
) {
  const groups = new Map<string, TradeRecord[]>()

  for (const trade of trades) {
    const keys = selector(trade)
      .map((key) => key.trim())
      .filter(Boolean)

    for (const key of keys.length > 0 ? keys : ['Unspecified']) {
      const current = groups.get(key) ?? []
      current.push(trade)
      groups.set(key, current)
    }
  }

  return Array.from(groups.entries())
    .map(([name, groupRows]) => buildPerformance(name, groupRows))
    .filter((group) => group.trades >= minimumTrades)
    .sort((left, right) => compareGroupOrder(left, right, order))
}

function buildSeriesFromMap(seriesMap: Map<string, number>) {
  return Array.from(seriesMap.entries()).map(([label, value]) => ({
    label,
    value: round(value),
  }))
}

function topSeries(groups: GroupPerformance[], limit = 6) {
  return groups.slice(0, limit).map((group) => ({ label: group.name, value: group.netPnl }))
}

function buildStreakSummary(trades: TradeRecord[]) {
  const orderedTrades = [...trades].sort(compareTradeRecency)

  if (orderedTrades.length === 0) {
    return {
      currentStreak: { label: 'None', count: 0 },
      bestStreak: { label: 'Wins', count: 0 },
      worstStreak: { label: 'Losses', count: 0 },
    }
  }

  const currentResult = orderedTrades[0].result
  let currentCount = 0

  for (const trade of orderedTrades) {
    if (trade.result === currentResult) {
      currentCount += 1
      continue
    }
    break
  }

  let bestWinStreak = 0
  let worstLossStreak = 0
  let winStreak = 0
  let lossStreak = 0

  for (const trade of [...orderedTrades].reverse()) {
    if (trade.result === 'win') {
      winStreak += 1
      lossStreak = 0
      bestWinStreak = Math.max(bestWinStreak, winStreak)
      continue
    }

    if (trade.result === 'loss') {
      lossStreak += 1
      winStreak = 0
      worstLossStreak = Math.max(worstLossStreak, lossStreak)
      continue
    }

    winStreak = 0
    lossStreak = 0
  }

  const currentLabel =
    currentResult === 'win' ? 'Wins' : currentResult === 'loss' ? 'Losses' : 'Breakeven'

  return {
    currentStreak: { label: currentLabel, count: currentCount },
    bestStreak: { label: 'Wins', count: bestWinStreak },
    worstStreak: { label: 'Losses', count: worstLossStreak },
  }
}

function getResolvedDateRange(filters: TradeFilters) {
  const today = new Date()
  const preset = filters.datePreset

  if (preset === '7d') {
    return {
      startDate: toDateKey(minusDays(today, 6)),
      endDate: toDateKey(today),
    }
  }

  if (preset === '30d') {
    return {
      startDate: toDateKey(minusDays(today, 29)),
      endDate: toDateKey(today),
    }
  }

  if (preset === 'thisMonth') {
    return {
      startDate: toDateKey(startOfMonth(today)),
      endDate: toDateKey(today),
    }
  }

  if (preset === 'previousMonth') {
    const thisMonthStart = startOfMonth(today)
    const previousMonthEnd = new Date(thisMonthStart)
    previousMonthEnd.setDate(0)
    const previousMonthStart = startOfMonth(previousMonthEnd)

    return {
      startDate: toDateKey(previousMonthStart),
      endDate: toDateKey(endOfMonth(previousMonthStart)),
    }
  }

  return {
    startDate: filters.startDate,
    endDate: filters.endDate,
  }
}

function dateRangeLabel(filters: TradeFilters) {
  if (filters.datePreset === '7d') {
    return 'Last 7 days'
  }

  if (filters.datePreset === '30d') {
    return 'Last 30 days'
  }

  if (filters.datePreset === 'thisMonth') {
    return 'This month'
  }

  if (filters.datePreset === 'previousMonth') {
    return 'Previous month'
  }

  const resolved = getResolvedDateRange(filters)

  if (resolved.startDate && resolved.endDate) {
    return `${resolved.startDate} to ${resolved.endDate}`
  }

  if (resolved.startDate) {
    return `Since ${resolved.startDate}`
  }

  if (resolved.endDate) {
    return `Up to ${resolved.endDate}`
  }

  return 'All time'
}

export function describeTradeFilters(filters: TradeFilters = defaultTradeFilters): FilterScopeSummary {
  const labels: string[] = []

  if (filters.search) {
    labels.push(`Search: ${filters.search}`)
  }
  if (filters.symbol) {
    labels.push(`Symbol: ${filters.symbol.toUpperCase()}`)
  }
  if (filters.setupType) {
    labels.push(`Setup: ${filters.setupType}`)
  }
  if (filters.timeframe) {
    labels.push(`Timeframe: ${filters.timeframe}`)
  }
  if (filters.side !== 'all') {
    labels.push(`Side: ${filters.side}`)
  }
  if (filters.result !== 'all') {
    labels.push(`Result: ${filters.result}`)
  }
  if (filters.mistakeMode !== 'all') {
    labels.push(filters.mistakeMode === 'mistake' ? 'Mistakes only' : 'Clean trades only')
  }
  if (filters.followedPlan !== 'all') {
    labels.push(filters.followedPlan === 'followed' ? 'Followed plan' : 'Broke plan')
  }
  if (filters.marketCondition) {
    labels.push(`Market: ${filters.marketCondition}`)
  }
  if (filters.tag) {
    labels.push(`Tag: ${filters.tag}`)
  }
  if (filters.mistakeTag) {
    labels.push(`Mistake tag: ${filters.mistakeTag}`)
  }

  const label = dateRangeLabel(filters)
  const description = labels.length > 0 ? `${label} • ${labels.join(' • ')}` : label

  return {
    label,
    description,
    filters: labels,
  }
}

export function filterTrades(trades: TradeRecord[], filters: TradeFilters = defaultTradeFilters) {
  const normalizedSearch = filters.search.trim().toLowerCase()
  const resolvedDateRange = getResolvedDateRange(filters)

  return trades.filter((trade) => {
    if (normalizedSearch) {
      const haystack = [
        trade.symbol,
        trade.setup_type,
        trade.timeframe,
        trade.market_condition ?? '',
        trade.trade_notes ?? '',
        trade.mistake_notes ?? '',
        trade.tags.join(' '),
        trade.mistake_tags.join(' '),
      ]
        .join(' ')
        .toLowerCase()

      if (!haystack.includes(normalizedSearch)) {
        return false
      }
    }

    if (filters.symbol && trade.symbol !== filters.symbol.toUpperCase()) {
      return false
    }

    if (filters.setupType && trade.setup_type !== filters.setupType) {
      return false
    }

    if (filters.timeframe && trade.timeframe !== filters.timeframe) {
      return false
    }

    if (filters.side !== 'all' && trade.side !== filters.side) {
      return false
    }

    if (filters.result !== 'all' && trade.result !== filters.result) {
      return false
    }

    if (filters.mistakeMode === 'mistake' && !trade.mistake_flag) {
      return false
    }

    if (filters.mistakeMode === 'clean' && trade.mistake_flag) {
      return false
    }

    if (filters.followedPlan === 'followed' && !trade.followed_plan) {
      return false
    }

    if (filters.followedPlan === 'broken' && trade.followed_plan) {
      return false
    }

    if (filters.marketCondition && (trade.market_condition ?? '') !== filters.marketCondition) {
      return false
    }

    if (filters.tag && !trade.tags.includes(filters.tag)) {
      return false
    }

    if (filters.mistakeTag && !trade.mistake_tags.includes(filters.mistakeTag)) {
      return false
    }

    if (resolvedDateRange.startDate && trade.trade_date < resolvedDateRange.startDate) {
      return false
    }

    if (resolvedDateRange.endDate && trade.trade_date > resolvedDateRange.endDate) {
      return false
    }

    return true
  })
}

export function sortTrades(trades: TradeRecord[], sort: TradeSort) {
  const sorted = [...trades]
  sorted.sort((left, right) => {
    const direction = sort.direction === 'asc' ? 1 : -1
    const leftValue = left[sort.field]
    const rightValue = right[sort.field]

    if (typeof leftValue === 'number' && typeof rightValue === 'number') {
      return (leftValue - rightValue) * direction
    }

    return String(leftValue ?? '').localeCompare(String(rightValue ?? '')) * direction
  })
  return sorted
}

function buildPeriodPerformance(label: string, trades: TradeRecord[]): PeriodPerformance {
  const performance = buildPerformance(label, trades)

  return {
    label,
    tradeCount: trades.length,
    netPnl: performance.netPnl,
    grossPnl: performance.grossPnl,
    fees: performance.fees,
    winRate: performance.winRate,
    averagePnl: performance.averagePnl,
  }
}

export function buildDashboardSummary(trades: TradeRecord[]): DashboardSummary {
  const today = new Date()
  const todayKey = toDateKey(today)
  const weekStart = startOfWeek(today)
  const monthStart = startOfMonth(today)
  const previousMonthEnd = new Date(monthStart)
  previousMonthEnd.setDate(0)
  const previousMonthStart = startOfMonth(previousMonthEnd)

  const overall = buildPerformance('All trades', trades)
  const winners = trades.filter((trade) => trade.result === 'win')
  const losers = trades.filter((trade) => trade.result === 'loss')
  const rrTrades = trades.filter((trade) => trade.risk_reward_ratio !== null)
  const rMultipleTrades = trades.filter((trade) => trade.r_multiple !== null)
  const setupPerformance = groupTrades(trades, (trade) => trade.setup_type)
  const symbolPerformance = groupTrades(trades, (trade) => trade.symbol)
  const timeframePerformance = groupTrades(trades, (trade) => trade.timeframe)
  const sidePerformance = groupTrades(trades, (trade) => trade.side, 1, sideOrder)
  const confidencePerformance = groupTrades(
    trades,
    (trade) => String(trade.confidence_rating),
    1,
    confidenceOrder,
  )
  const dayPerformance = groupTrades(
    trades,
    (trade) => formatDayOfWeek(trade.trade_date),
    1,
    weekdayOrder,
  )
  const timeOfDayPerformance = groupTrades(
    trades,
    (trade) => formatTimeOfDay(trade.trade_time),
    1,
    timeOfDayOrder,
  )
  const marketConditionPerformance = groupTrades(
    trades,
    (trade) => trade.market_condition ?? 'Unspecified',
  )
  const followedPlanPerformance = groupTrades(
    trades,
    (trade) => (trade.followed_plan ? 'Followed plan' : 'Broke plan'),
    1,
    followedPlanOrder,
  )
  const mistakeTagPerformance = groupTradesMany(
    trades.filter((trade) => trade.mistake_flag),
    (trade) =>
      trade.mistake_tags.length > 0
        ? trade.mistake_tags
        : [trade.mistake_type ?? 'Unspecified mistake'],
  )

  const totalNetPnl = trades.reduce((sum, trade) => sum + trade.net_pnl, 0)
  const totalGrossPnl = trades.reduce((sum, trade) => sum + trade.gross_pnl, 0)
  const totalFees = trades.reduce((sum, trade) => sum + trade.fees, 0)
  const dailyPnl = trades
    .filter((trade) => trade.trade_date === todayKey)
    .reduce((sum, trade) => sum + trade.net_pnl, 0)
  const weeklyPnl = trades
    .filter((trade) => toDate(trade.trade_date) >= weekStart)
    .reduce((sum, trade) => sum + trade.net_pnl, 0)
  const monthlyPnl = trades
    .filter((trade) => toDate(trade.trade_date) >= monthStart)
    .reduce((sum, trade) => sum + trade.net_pnl, 0)

  const orderedTrades = [...trades].sort((left, right) => toExecutionDate(left).getTime() - toExecutionDate(right).getTime())
  const descendingTrades = [...trades].sort(compareTradeRecency)
  const equityCurveMap = new Map<string, number>()
  const pnlByDayMap = new Map<string, number>()
  let runningEquity = 0
  let peakEquity = 0
  let maxDrawdown = 0

  for (const trade of orderedTrades) {
    runningEquity += trade.net_pnl
    const label = trade.trade_time ? `${trade.trade_date} ${trade.trade_time}` : trade.trade_date
    equityCurveMap.set(label, runningEquity)
    pnlByDayMap.set(trade.trade_date, safeNumber(pnlByDayMap.get(trade.trade_date)) + trade.net_pnl)
    peakEquity = Math.max(peakEquity, runningEquity)
    maxDrawdown = Math.max(maxDrawdown, peakEquity - runningEquity)
  }

  const pnlByDay = buildSeriesFromMap(pnlByDayMap)
  const bestDay = pnlByDay.length === 0 ? null : [...pnlByDay].sort((left, right) => right.value - left.value)[0]
  const worstDay = pnlByDay.length === 0 ? null : [...pnlByDay].sort((left, right) => left.value - right.value)[0]
  const mistakeTrades = trades.filter((trade) => trade.mistake_flag)
  const cleanTrades = trades.filter((trade) => !trade.mistake_flag)
  const streaks = buildStreakSummary(trades)

  return {
    totalNetPnl: round(totalNetPnl),
    totalGrossPnl: round(totalGrossPnl),
    totalFees: round(totalFees),
    dailyPnl: round(dailyPnl),
    weeklyPnl: round(weeklyPnl),
    monthlyPnl: round(monthlyPnl),
    totalTrades: trades.length,
    winRate: overall.winRate,
    lossRate: overall.lossRate,
    averageWinner: overall.averageWinner,
    averageLoser: overall.averageLoser,
    largestWinner: overall.largestWinner,
    largestLoser: overall.largestLoser,
    profitFactor: overall.profitFactor,
    averageRiskReward:
      rrTrades.length === 0
        ? null
        : round(
            rrTrades.reduce((sum, trade) => sum + safeNumber(trade.risk_reward_ratio), 0) /
              rrTrades.length,
            2,
          ),
    averageRMultiple:
      rMultipleTrades.length === 0
        ? null
        : round(
            rMultipleTrades.reduce((sum, trade) => sum + safeNumber(trade.r_multiple), 0) /
              rMultipleTrades.length,
            2,
          ),
    expectancy: overall.expectancy,
    averagePnlPerTrade: overall.averagePnl,
    mistakeRate: overall.mistakeRate,
    currentStreak: streaks.currentStreak,
    bestStreak: streaks.bestStreak,
    worstStreak: streaks.worstStreak,
    bestDay,
    worstDay,
    maxDrawdown: round(maxDrawdown),
    bestSetup: setupPerformance[0] ?? null,
    worstSetup:
      setupPerformance.length === 0 ? null : [...setupPerformance].sort((left, right) => left.netPnl - right.netPnl)[0],
    bestSymbol: symbolPerformance[0] ?? null,
    worstSymbol:
      symbolPerformance.length === 0
        ? null
        : [...symbolPerformance].sort((left, right) => left.netPnl - right.netPnl)[0],
    bestTimeframe: timeframePerformance[0] ?? null,
    worstTimeframe:
      timeframePerformance.length === 0
        ? null
        : [...timeframePerformance].sort((left, right) => left.netPnl - right.netPnl)[0],
    longShortPerformance: sidePerformance,
    confidencePerformance,
    performanceBySetup: setupPerformance,
    performanceBySymbol: symbolPerformance,
    performanceByTimeframe: timeframePerformance,
    performanceByDay: dayPerformance,
    performanceByTimeOfDay: timeOfDayPerformance,
    performanceByMarketCondition: marketConditionPerformance,
    performanceByFollowedPlan: followedPlanPerformance,
    performanceByMistakeTag: mistakeTagPerformance,
    equityCurve: buildSeriesFromMap(equityCurveMap),
    pnlByDay,
    pnlBySetup: topSeries(setupPerformance),
    pnlBySymbol: topSeries(symbolPerformance),
    pnlByTimeOfDay: timeOfDayPerformance.map((group) => ({ label: group.name, value: group.netPnl })),
    winRateBySetup: setupPerformance.slice(0, 6).map((group) => ({
      label: group.name,
      value: group.winRate,
    })),
    mistakeVsCleanPnl: [
      {
        label: 'Mistake trades',
        value: round(mistakeTrades.reduce((sum, trade) => sum + trade.net_pnl, 0)),
      },
      {
        label: 'Clean trades',
        value: round(cleanTrades.reduce((sum, trade) => sum + trade.net_pnl, 0)),
      },
    ],
    confidenceVsPnl: confidencePerformance.map((group) => ({
      label: group.name,
      value: group.averagePnl,
    })),
    winLossDistribution: [
      { label: 'Wins', value: winners.length },
      { label: 'Losses', value: losers.length },
      {
        label: 'Breakeven',
        value: trades.filter((trade) => trade.result === 'breakeven').length,
      },
    ],
    recentPeriods: [
      buildPeriodPerformance(
        'Last 7 days',
        trades.filter((trade) => trade.trade_date >= toDateKey(minusDays(today, 6))),
      ),
      buildPeriodPerformance(
        'Last 30 days',
        trades.filter((trade) => trade.trade_date >= toDateKey(minusDays(today, 29))),
      ),
      buildPeriodPerformance(
        'This month',
        trades.filter((trade) => toDate(trade.trade_date) >= monthStart),
      ),
      buildPeriodPerformance(
        'Previous month',
        trades.filter(
          (trade) =>
            toDate(trade.trade_date) >= previousMonthStart &&
            toDate(trade.trade_date) <= endOfMonth(previousMonthStart),
        ),
      ),
    ],
    recentTrades: descendingTrades.slice(0, 12),
  }
}

export function buildMistakeSummary(trades: TradeRecord[]): MistakeSummary {
  const mistakeTrades = trades.filter((trade) => trade.mistake_flag)
  const groups = groupTradesMany(
    mistakeTrades,
    (trade) =>
      trade.mistake_tags.length > 0
        ? trade.mistake_tags
        : [trade.mistake_type ?? 'Unspecified mistake'],
  )

  return {
    totalMistakeTrades: mistakeTrades.length,
    totalMistakePnl: round(mistakeTrades.reduce((sum, trade) => sum + trade.net_pnl, 0)),
    avoidableLosses: round(
      mistakeTrades
        .filter((trade) => trade.net_pnl < 0)
        .reduce((sum, trade) => sum + Math.abs(trade.net_pnl), 0),
    ),
    groups,
  }
}

export function buildInsights(trades: TradeRecord[]): InsightCardData[] {
  if (trades.length === 0) {
    return []
  }

  const insights: InsightCardData[] = []
  const summary = buildDashboardSummary(trades)
  const lowConfidence = trades.filter((trade) => trade.confidence_rating < 6)
  const highConfidence = trades.filter((trade) => trade.confidence_rating >= 6)
  const mistakeSummary = buildMistakeSummary(trades)
  const followedPlanPerformance = summary.performanceByFollowedPlan
  const timeOfDayPerformance = summary.performanceByTimeOfDay

  if (summary.bestSetup && summary.bestSetup.netPnl > 0) {
    insights.push({
      id: 'best-setup',
      title: 'Best setup is carrying real edge',
      finding: `${summary.bestSetup.name} is your strongest setup in this scope by net PnL.`,
      evidence: `${summary.bestSetup.trades} trades, ${summary.bestSetup.winRate}% win rate, ${summary.bestSetup.netPnl.toFixed(2)} net PnL.`,
      tone: 'positive',
    })
  }

  if (summary.worstSymbol && summary.worstSymbol.netPnl < 0) {
    insights.push({
      id: 'weak-symbol',
      title: 'One symbol is dragging results down',
      finding: `${summary.worstSymbol.name} is the weakest symbol in the current scope.`,
      evidence: `${summary.worstSymbol.trades} trades for ${summary.worstSymbol.netPnl.toFixed(2)} net PnL.`,
      tone: 'negative',
    })
  }

  if (lowConfidence.length >= 3 && highConfidence.length >= 3) {
    const lowConfidencePnl = lowConfidence.reduce((sum, trade) => sum + trade.net_pnl, 0)
    const highConfidencePnl = highConfidence.reduce((sum, trade) => sum + trade.net_pnl, 0)

    if (highConfidencePnl !== lowConfidencePnl) {
      insights.push({
        id: 'confidence-split',
        title: 'Confidence quality is measurable',
        finding:
          highConfidencePnl > lowConfidencePnl
            ? 'Higher-confidence trades are outperforming lower-confidence trades.'
            : 'Lower-confidence trades are unexpectedly outperforming your higher-confidence trades.',
        evidence: `Confidence 6-10: ${highConfidence.length} trades, ${round(highConfidencePnl)} net. Confidence 1-5: ${lowConfidence.length} trades, ${round(lowConfidencePnl)} net.`,
        tone: 'neutral',
      })
    }
  }

  if (followedPlanPerformance.length === 2) {
    const followed = followedPlanPerformance.find((group) => group.name === 'Followed plan')
    const broken = followedPlanPerformance.find((group) => group.name === 'Broke plan')

    if (followed && broken && followed.netPnl !== broken.netPnl) {
      insights.push({
        id: 'plan-discipline',
        title: 'Plan discipline has a visible payoff',
        finding:
          followed.netPnl > broken.netPnl
            ? 'Trades marked as within plan are outperforming trades that broke process.'
            : 'Trades marked as outside plan are not the main drag right now. Review whether your plan labels are consistent.',
        evidence: `Followed plan: ${followed.netPnl.toFixed(2)} net. Broke plan: ${broken.netPnl.toFixed(2)} net.`,
        tone: followed.netPnl > broken.netPnl ? 'positive' : 'neutral',
      })
    }
  }

  if (mistakeSummary.totalMistakeTrades > 0) {
    insights.push({
      id: 'mistake-cost',
      title: 'Mistakes are producing a visible cost',
      finding: `Trades marked as mistakes have produced ${round(mistakeSummary.totalMistakePnl)} net PnL.`,
      evidence: `${mistakeSummary.totalMistakeTrades} mistake trades and ${round(mistakeSummary.avoidableLosses)} in avoidable losses.`,
      tone: mistakeSummary.totalMistakePnl < 0 ? 'negative' : 'neutral',
    })
  }

  if (timeOfDayPerformance.length >= 2) {
    const ordered = [...timeOfDayPerformance].sort((left, right) => right.netPnl - left.netPnl)
    const strongest = ordered[0]
    const weakest = ordered[ordered.length - 1]

    if (strongest && weakest && strongest.name !== weakest.name && strongest.netPnl !== weakest.netPnl) {
      insights.push({
        id: 'time-of-day',
        title: 'Time of day changes your outcomes',
        finding: `${strongest.name} trades are outperforming ${weakest.name.toLowerCase()} trades in the current scope.`,
        evidence: `${strongest.name}: ${strongest.netPnl.toFixed(2)} net. ${weakest.name}: ${weakest.netPnl.toFixed(2)} net.`,
        tone: 'neutral',
      })
    }
  }

  return insights.slice(0, 6)
}

export { buildPreviewTrade, deriveTradeFields, sanitizeTradeInput }

export function sideLabel(side: TradeSide) {
  return side === 'long' ? 'Long' : 'Short'
}

export function resultLabel(result: TradeResult) {
  return result === 'breakeven' ? 'Breakeven' : result === 'win' ? 'Win' : 'Loss'
}
