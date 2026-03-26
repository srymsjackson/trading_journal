import type { ImportSource, ImportStatus } from './import'

export type TradeSide = 'long' | 'short'
export type TradeResult = 'win' | 'loss' | 'breakeven'
export type DatePreset = 'all' | '7d' | '30d' | 'thisMonth' | 'previousMonth' | 'custom'
export type FollowedPlanFilter = 'all' | 'followed' | 'broken'
export type SortableTradeField =
  | 'trade_date'
  | 'trade_time'
  | 'symbol'
  | 'setup_type'
  | 'timeframe'
  | 'confidence_rating'
  | 'net_pnl'

export interface TradeInput {
  trade_date: string
  trade_time: string | null
  symbol: string
  side: TradeSide
  entry_price: number
  exit_price: number
  quantity: number
  stop_loss: number | null
  take_profit: number | null
  fees: number
  gross_pnl_override: number | null
  net_pnl_override: number | null
  timeframe: string
  setup_type: string
  confidence_rating: number
  mistake_flag: boolean
  mistake_type: string | null
  mistake_tags: string[]
  followed_plan: boolean
  trade_notes: string | null
  mistake_notes: string | null
  tags: string[]
  screenshot_url: string | null
  screenshot_urls: string[]
  account_label: string | null
  market_condition: string | null
}

export interface TradeRecord extends TradeInput {
  id: string
  user_id: string
  gross_pnl: number
  net_pnl: number
  risk_amount: number | null
  r_multiple: number | null
  risk_reward_ratio: number | null
  result: TradeResult
  import_source: ImportSource | null
  import_status: ImportStatus | null
  external_trade_key: string | null
  external_account_id: string | null
  imported_at: string | null
  last_synced_at: string | null
  is_auto_imported: boolean
  created_at: string
  updated_at: string
}

export interface TradeFilters {
  search: string
  symbol: string
  setupType: string
  timeframe: string
  side: 'all' | TradeSide
  result: 'all' | TradeResult
  mistakeMode: 'all' | 'mistake' | 'clean'
  followedPlan: FollowedPlanFilter
  marketCondition: string
  tag: string
  mistakeTag: string
  datePreset: DatePreset
  startDate: string
  endDate: string
}

export interface TradeSort {
  field: SortableTradeField
  direction: 'asc' | 'desc'
}

export interface GroupPerformance {
  name: string
  trades: number
  netPnl: number
  grossPnl: number
  fees: number
  averagePnl: number
  averageWinner: number
  averageLoser: number
  largestWinner: number
  largestLoser: number
  winRate: number
  lossRate: number
  mistakeRate: number
  expectancy: number
  profitFactor: number | null
  averageRiskReward: number | null
  averageRMultiple: number | null
}

export interface InsightCardData {
  id: string
  title: string
  finding: string
  evidence: string
  tone: 'positive' | 'negative' | 'neutral'
}

export interface SeriesDatum {
  label: string
  value: number
}

export interface StreakSummary {
  label: string
  count: number
}

export interface PeriodPerformance {
  label: string
  tradeCount: number
  netPnl: number
  grossPnl: number
  fees: number
  winRate: number
  averagePnl: number
}

export interface FilterScopeSummary {
  label: string
  description: string
  filters: string[]
}

export interface DashboardSummary {
  totalNetPnl: number
  totalGrossPnl: number
  totalFees: number
  dailyPnl: number
  weeklyPnl: number
  monthlyPnl: number
  totalTrades: number
  winRate: number
  lossRate: number
  averageWinner: number
  averageLoser: number
  largestWinner: number
  largestLoser: number
  profitFactor: number | null
  averageRiskReward: number | null
  averageRMultiple: number | null
  expectancy: number
  averagePnlPerTrade: number
  mistakeRate: number
  currentStreak: StreakSummary
  bestStreak: StreakSummary
  worstStreak: StreakSummary
  bestDay: SeriesDatum | null
  worstDay: SeriesDatum | null
  maxDrawdown: number
  bestSetup: GroupPerformance | null
  worstSetup: GroupPerformance | null
  bestSymbol: GroupPerformance | null
  worstSymbol: GroupPerformance | null
  bestTimeframe: GroupPerformance | null
  worstTimeframe: GroupPerformance | null
  longShortPerformance: GroupPerformance[]
  confidencePerformance: GroupPerformance[]
  performanceBySetup: GroupPerformance[]
  performanceBySymbol: GroupPerformance[]
  performanceByTimeframe: GroupPerformance[]
  performanceByDay: GroupPerformance[]
  performanceByTimeOfDay: GroupPerformance[]
  performanceByMarketCondition: GroupPerformance[]
  performanceByFollowedPlan: GroupPerformance[]
  performanceByMistakeTag: GroupPerformance[]
  equityCurve: SeriesDatum[]
  pnlByDay: SeriesDatum[]
  pnlBySetup: SeriesDatum[]
  pnlBySymbol: SeriesDatum[]
  pnlByTimeOfDay: SeriesDatum[]
  winRateBySetup: SeriesDatum[]
  mistakeVsCleanPnl: SeriesDatum[]
  confidenceVsPnl: SeriesDatum[]
  winLossDistribution: SeriesDatum[]
  recentPeriods: PeriodPerformance[]
  recentTrades: TradeRecord[]
}

export interface MistakeSummary {
  totalMistakeTrades: number
  totalMistakePnl: number
  avoidableLosses: number
  groups: GroupPerformance[]
}