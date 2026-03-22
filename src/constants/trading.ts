import type { TradeFilters, TradeInput } from '../types/trade'

export const defaultTimeframeSuggestions = ['1m', '5m', '15m', '1h', '4h', '1d']

export const defaultSetupSuggestions = [
  'Breakout',
  'Pullback',
  'Trend continuation',
  'Reversal',
  'Range fade',
  'Opening drive',
]

export const defaultMistakeTypes = [
  'Early entry',
  'Late exit',
  'Oversized position',
  'Ignored stop loss',
  'Low quality setup',
  'Revenge trade',
]

export const confidenceOptions = Array.from({ length: 10 }, (_, index) => index + 1)

export const defaultTradeInput: TradeInput = {
  trade_date: new Date().toISOString().slice(0, 10),
  symbol: '',
  side: 'long',
  entry_price: 0,
  exit_price: 0,
  quantity: 1,
  stop_loss: null,
  take_profit: null,
  fees: 0,
  timeframe: '5m',
  setup_type: '',
  confidence_rating: 5,
  mistake_flag: false,
  mistake_type: null,
  followed_plan: true,
  trade_notes: null,
  mistake_notes: null,
  tags: [],
  screenshot_urls: [],
  account_label: null,
  market_condition: null,
  pnl_override_enabled: false,
  pnl_override_gross: null,
  pnl_override_net: null,
  import_source: null,
  imported_at: null,
  trade_fingerprint: null,
  import_warnings: [],
}

export const defaultTradeFilters: TradeFilters = {
  search: '',
  symbol: '',
  accountLabel: '',
  setupType: '',
  timeframe: '',
  side: 'all',
  result: 'all',
  mistakeMode: 'all',
  startDate: '',
  endDate: '',
}