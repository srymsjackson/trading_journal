export type TradeSide = 'long' | 'short'
export type TradeResult = 'win' | 'loss' | 'breakeven'
export type SortableTradeField =
  | 'trade_date'
  | 'symbol'
  | 'setup_type'
  | 'timeframe'
  | 'confidence_rating'
  | 'net_pnl'

export interface TradeInput {
  trade_date: string
  symbol: string
  side: TradeSide
  entry_price: number
  exit_price: number
  quantity: number
  stop_loss: number | null
  take_profit: number | null
  fees: number
  timeframe: string
  setup_type: string
  confidence_rating: number
  mistake_flag: boolean
  mistake_type: string | null
  followed_plan: boolean
  trade_notes: string | null
  mistake_notes: string | null
  tags: string[]
  screenshot_urls: string[]
  account_label: string | null
  market_condition: string | null
  pnl_override_enabled: boolean
  pnl_override_gross: number | null
  pnl_override_net: number | null
  import_source: string | null
  imported_at: string | null
  trade_fingerprint: string | null
  import_warnings: string[]
}

export interface TradeRecord extends TradeInput {
  id: string
  user_id: string
  gross_pnl: number
  net_pnl: number
  risk_reward_ratio: number | null
  result: TradeResult
  created_at: string
  updated_at: string
}

export interface TradeFilters {
  search: string
  symbol: string
  accountLabel: string
  setupType: string
  timeframe: string
  side: 'all' | TradeSide
  result: 'all' | TradeResult
  mistakeMode: 'all' | 'mistake' | 'clean'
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
  averagePnl: number
  winRate: number
  mistakeRate: number
  expectancy: number
  averageRiskReward: number | null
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

export interface DashboardSummary {
  totalPnl: number
  dailyPnl: number
  weeklyPnl: number
  monthlyPnl: number
  totalTrades: number
  winRate: number
  averageWinner: number
  averageLoser: number
  averageRiskReward: number | null
  expectancyPerTrade: number
  mistakeRate: number
  currentWinStreak: number
  currentLossStreak: number
  bestSetup: GroupPerformance | null
  worstSetup: GroupPerformance | null
  bestTimeframe: GroupPerformance | null
  worstTimeframe: GroupPerformance | null
  longShortPerformance: GroupPerformance[]
  confidencePerformance: GroupPerformance[]
  performanceBySetup: GroupPerformance[]
  performanceByTimeframe: GroupPerformance[]
  performanceByDay: GroupPerformance[]
  equityCurve: SeriesDatum[]
  pnlByDay: SeriesDatum[]
  pnlBySetup: SeriesDatum[]
  winRateBySetup: SeriesDatum[]
  mistakeVsCleanPnl: SeriesDatum[]
  confidenceVsPnl: SeriesDatum[]
}

export interface MistakeSummary {
  totalMistakeTrades: number
  totalMistakePnl: number
  avoidableLosses: number
  groups: GroupPerformance[]
}