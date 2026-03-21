import { defaultTradeFilters } from '../constants/trading'
import type {
  DashboardSummary,
  GroupPerformance,
  InsightCardData,
  MistakeSummary,
  SeriesDatum,
  TradeFilters,
  TradeInput,
  TradeRecord,
  TradeResult,
  TradeSide,
  TradeSort,
} from '../types/trade'

function safeNumber(value: number | null | undefined) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return 0
  }

  return value
}

function round(value: number, digits = 2) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function toDate(value: string) {
  return new Date(`${value}T00:00:00`)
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

function formatDayOfWeek(value: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(toDate(value))
}

function getResultFromNetPnl(netPnl: number): TradeResult {
  if (netPnl > 0) {
    return 'win'
  }
  if (netPnl < 0) {
    return 'loss'
  }
  return 'breakeven'
}

function getRiskRewardRatio(input: TradeInput) {
  if (input.stop_loss === null || input.take_profit === null) {
    return null
  }

  const riskPerUnit =
    input.side === 'long'
      ? input.entry_price - input.stop_loss
      : input.stop_loss - input.entry_price
  const rewardPerUnit =
    input.side === 'long'
      ? input.take_profit - input.entry_price
      : input.entry_price - input.take_profit

  if (riskPerUnit <= 0 || rewardPerUnit <= 0) {
    return null
  }

  return round(rewardPerUnit / riskPerUnit, 2)
}

function getGrossPnl(input: TradeInput) {
  const priceDifference =
    input.side === 'long'
      ? input.exit_price - input.entry_price
      : input.entry_price - input.exit_price

  return round(priceDifference * input.quantity, 2)
}

function buildPerformance(name: string, trades: TradeRecord[]): GroupPerformance {
  const totalNetPnl = trades.reduce((sum, trade) => sum + trade.net_pnl, 0)
  const wins = trades.filter((trade) => trade.result === 'win').length
  const riskRewardValues = trades
    .map((trade) => trade.risk_reward_ratio)
    .filter((value): value is number => value !== null)

  return {
    name,
    trades: trades.length,
    netPnl: round(totalNetPnl),
    averagePnl: trades.length === 0 ? 0 : round(totalNetPnl / trades.length),
    winRate: trades.length === 0 ? 0 : round((wins / trades.length) * 100, 1),
    mistakeRate:
      trades.length === 0
        ? 0
        : round(
            (trades.filter((trade) => trade.mistake_flag).length / trades.length) * 100,
            1,
          ),
    expectancy: trades.length === 0 ? 0 : round(totalNetPnl / trades.length),
    averageRiskReward:
      riskRewardValues.length === 0
        ? null
        : round(
            riskRewardValues.reduce((sum, value) => sum + value, 0) / riskRewardValues.length,
            2,
          ),
  }
}

function groupTrades(
  trades: TradeRecord[],
  selector: (trade: TradeRecord) => string,
  minimumTrades = 1,
) {
  const groups = new Map<string, TradeRecord[]>()

  for (const trade of trades) {
    const key = selector(trade).trim() || 'Unspecified'
    const current = groups.get(key) ?? []
    current.push(trade)
    groups.set(key, current)
  }

  return Array.from(groups.entries())
    .map(([name, groupTrades]) => buildPerformance(name, groupTrades))
    .filter((group) => group.trades >= minimumTrades)
    .sort((left, right) => right.netPnl - left.netPnl)
}

function buildSeriesFromMap(seriesMap: Map<string, number>): SeriesDatum[] {
  return Array.from(seriesMap.entries()).map(([label, value]) => ({
    label,
    value: round(value),
  }))
}

function topSeries(groups: GroupPerformance[], limit = 6) {
  return groups.slice(0, limit).map((group) => ({ label: group.name, value: group.netPnl }))
}

function currentStreaks(trades: TradeRecord[]) {
  const orderedTrades = [...trades].sort((left, right) => right.trade_date.localeCompare(left.trade_date))
  let currentWinStreak = 0
  let currentLossStreak = 0

  for (const trade of orderedTrades) {
    if (trade.result === 'win' && currentLossStreak === 0) {
      currentWinStreak += 1
      continue
    }

    if (trade.result === 'loss' && currentWinStreak === 0) {
      currentLossStreak += 1
      continue
    }

    break
  }

  return { currentWinStreak, currentLossStreak }
}

export function deriveTradeFields(input: TradeInput) {
  const grossPnl = getGrossPnl(input)
  const netPnl = round(grossPnl - input.fees)
  const result = getResultFromNetPnl(netPnl)
  const riskRewardRatio = getRiskRewardRatio(input)

  return {
    gross_pnl: grossPnl,
    net_pnl: netPnl,
    result,
    risk_reward_ratio: riskRewardRatio,
  }
}

export function sanitizeTradeInput(input: TradeInput): TradeInput {
  return {
    ...input,
    symbol: input.symbol.trim().toUpperCase(),
    timeframe: input.timeframe.trim(),
    setup_type: input.setup_type.trim(),
    mistake_type: input.mistake_type?.trim() || null,
    trade_notes: input.trade_notes?.trim() || null,
    mistake_notes: input.mistake_notes?.trim() || null,
    account_label: input.account_label?.trim() || null,
    market_condition: input.market_condition?.trim() || null,
    tags: input.tags.filter(Boolean),
    screenshot_urls: input.screenshot_urls.filter(Boolean),
  }
}

export function filterTrades(trades: TradeRecord[], filters: TradeFilters = defaultTradeFilters) {
  const normalizedSearch = filters.search.trim().toLowerCase()

  return trades.filter((trade) => {
    if (normalizedSearch) {
      const haystack = [
        trade.symbol,
        trade.setup_type,
        trade.timeframe,
        trade.trade_notes ?? '',
        trade.mistake_notes ?? '',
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

    if (filters.startDate && trade.trade_date < filters.startDate) {
      return false
    }

    if (filters.endDate && trade.trade_date > filters.endDate) {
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

    return String(leftValue).localeCompare(String(rightValue)) * direction
  })
  return sorted
}

export function buildDashboardSummary(trades: TradeRecord[]): DashboardSummary {
  const today = new Date()
  const todayKey = today.toISOString().slice(0, 10)
  const weekStart = startOfWeek(today)
  const monthStart = startOfMonth(today)
  const winners = trades.filter((trade) => trade.result === 'win')
  const losers = trades.filter((trade) => trade.result === 'loss')
  const rrTrades = trades.filter((trade) => trade.risk_reward_ratio !== null)
  const setupPerformance = groupTrades(trades, (trade) => trade.setup_type, 1)
  const timeframePerformance = groupTrades(trades, (trade) => trade.timeframe, 1)
  const sidePerformance = groupTrades(trades, (trade) => trade.side, 1)
  const confidencePerformance = groupTrades(trades, (trade) => String(trade.confidence_rating), 1)
  const dayPerformance = groupTrades(trades, (trade) => formatDayOfWeek(trade.trade_date), 1)

  const totalPnl = trades.reduce((sum, trade) => sum + trade.net_pnl, 0)
  const dailyPnl = trades
    .filter((trade) => trade.trade_date === todayKey)
    .reduce((sum, trade) => sum + trade.net_pnl, 0)
  const weeklyPnl = trades
    .filter((trade) => toDate(trade.trade_date) >= weekStart)
    .reduce((sum, trade) => sum + trade.net_pnl, 0)
  const monthlyPnl = trades
    .filter((trade) => toDate(trade.trade_date) >= monthStart)
    .reduce((sum, trade) => sum + trade.net_pnl, 0)

  const equityCurveMap = new Map<string, number>()
  const pnlByDayMap = new Map<string, number>()
  const orderedTrades = [...trades].sort((left, right) => left.trade_date.localeCompare(right.trade_date))
  let runningEquity = 0

  for (const trade of orderedTrades) {
    runningEquity += trade.net_pnl
    equityCurveMap.set(trade.trade_date, runningEquity)
    pnlByDayMap.set(trade.trade_date, safeNumber(pnlByDayMap.get(trade.trade_date)) + trade.net_pnl)
  }

  const mistakeTrades = trades.filter((trade) => trade.mistake_flag)
  const cleanTrades = trades.filter((trade) => !trade.mistake_flag)
  const { currentWinStreak, currentLossStreak } = currentStreaks(trades)

  return {
    totalPnl: round(totalPnl),
    dailyPnl: round(dailyPnl),
    weeklyPnl: round(weeklyPnl),
    monthlyPnl: round(monthlyPnl),
    totalTrades: trades.length,
    winRate: trades.length === 0 ? 0 : round((winners.length / trades.length) * 100, 1),
    averageWinner:
      winners.length === 0
        ? 0
        : round(winners.reduce((sum, trade) => sum + trade.net_pnl, 0) / winners.length),
    averageLoser:
      losers.length === 0
        ? 0
        : round(losers.reduce((sum, trade) => sum + trade.net_pnl, 0) / losers.length),
    averageRiskReward:
      rrTrades.length === 0
        ? null
        : round(
            rrTrades.reduce((sum, trade) => sum + safeNumber(trade.risk_reward_ratio), 0) /
              rrTrades.length,
            2,
          ),
    expectancyPerTrade: trades.length === 0 ? 0 : round(totalPnl / trades.length),
    mistakeRate:
      trades.length === 0 ? 0 : round((mistakeTrades.length / trades.length) * 100, 1),
    currentWinStreak,
    currentLossStreak,
    bestSetup: setupPerformance[0] ?? null,
    worstSetup: setupPerformance.at(-1) ?? null,
    bestTimeframe: timeframePerformance[0] ?? null,
    worstTimeframe: timeframePerformance.at(-1) ?? null,
    longShortPerformance: sidePerformance,
    confidencePerformance,
    performanceBySetup: setupPerformance,
    performanceByTimeframe: timeframePerformance,
    performanceByDay: dayPerformance,
    equityCurve: buildSeriesFromMap(equityCurveMap),
    pnlByDay: buildSeriesFromMap(pnlByDayMap),
    pnlBySetup: topSeries(setupPerformance),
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
  }
}

export function buildMistakeSummary(trades: TradeRecord[]): MistakeSummary {
  const mistakeTrades = trades.filter((trade) => trade.mistake_flag)
  const groups = groupTrades(
    mistakeTrades,
    (trade) => trade.mistake_type ?? 'Unspecified mistake',
    1,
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
  const lowRiskReward = trades.filter(
    (trade) => trade.risk_reward_ratio !== null && trade.risk_reward_ratio < 1,
  )
  const mistakeSummary = buildMistakeSummary(trades)

  if (summary.bestSetup) {
    insights.push({
      id: 'best-setup',
      title: 'Keep leaning on your proven setup',
      finding: `${summary.bestSetup.name} is your best-performing setup by net PnL.`,
      evidence: `${summary.bestSetup.trades} trades, ${summary.bestSetup.winRate}% win rate, ${summary.bestSetup.netPnl.toFixed(2)} net PnL.`,
      tone: 'positive',
    })
  }

  if (summary.worstTimeframe && summary.worstTimeframe.netPnl < 0) {
    insights.push({
      id: 'worst-timeframe',
      title: 'A timeframe is dragging performance down',
      finding: `${summary.worstTimeframe.name} is your weakest timeframe right now.`,
      evidence: `${summary.worstTimeframe.trades} trades for ${summary.worstTimeframe.netPnl.toFixed(2)} net PnL.`,
      tone: 'negative',
    })
  }

  if (lowConfidence.length >= 3 && highConfidence.length >= 3) {
    const lowConfidencePnl = lowConfidence.reduce((sum, trade) => sum + trade.net_pnl, 0)
    const highConfidencePnl = highConfidence.reduce((sum, trade) => sum + trade.net_pnl, 0)

    if (highConfidencePnl > lowConfidencePnl) {
      insights.push({
        id: 'confidence-split',
        title: 'Confidence quality is measurable',
        finding: 'Trades with confidence 6 or higher are outperforming low-confidence trades.',
        evidence: `High confidence: ${highConfidence.length} trades, ${round(highConfidencePnl)} net. Low confidence: ${lowConfidence.length} trades, ${round(lowConfidencePnl)} net.`,
        tone: 'neutral',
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

  if (lowRiskReward.length >= 3) {
    const lowRiskRewardPnl = lowRiskReward.reduce((sum, trade) => sum + trade.net_pnl, 0)
    if (lowRiskRewardPnl < 0) {
      insights.push({
        id: 'low-rr',
        title: 'Low R:R trades are not carrying their weight',
        finding: 'Trades below 1.0 R:R are net negative.',
        evidence: `${lowRiskReward.length} trades for ${round(lowRiskRewardPnl)} net PnL.`,
        tone: 'negative',
      })
    }
  }

  const sidePerformance = summary.longShortPerformance
  if (sidePerformance.length === 2 && sidePerformance[0].netPnl !== sidePerformance[1].netPnl) {
    const strongerSide = [...sidePerformance].sort((left, right) => right.netPnl - left.netPnl)[0]
    insights.push({
      id: 'side-performance',
      title: 'One side currently has the edge',
      finding: `${strongerSide.name === 'long' ? 'Long' : 'Short'} trades are outperforming the other side.`,
      evidence: `${strongerSide.trades} trades for ${strongerSide.netPnl.toFixed(2)} net PnL.`,
      tone: 'neutral',
    })
  }

  return insights.slice(0, 6)
}

export function buildPreviewTrade(input: TradeInput): TradeRecord {
  const derived = deriveTradeFields(input)
  return {
    id: 'preview',
    user_id: 'preview',
    ...input,
    ...derived,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }
}

export function sideLabel(side: TradeSide) {
  return side === 'long' ? 'Long' : 'Short'
}