import type { TradeFilters, TradeInput } from '../types/trade'

function getCurrentDateString() {
  return new Date().toISOString().slice(0, 10)
}

function getCurrentTimeString() {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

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

export function createDefaultTradeInput(): TradeInput {
  return {
    trade_date: getCurrentDateString(),
    trade_time: getCurrentTimeString(),
    symbol: '',
    side: 'long',
    entry_price: 0,
    exit_price: 0,
    quantity: 1,
    stop_loss: null,
    take_profit: null,
    fees: 0,
    gross_pnl_override: null,
    net_pnl_override: null,
    timeframe: '5m',
    setup_type: '',
    confidence_rating: 5,
    mistake_flag: false,
    mistake_type: null,
    mistake_tags: [],
    followed_plan: true,
    trade_notes: null,
    mistake_notes: null,
    tags: [],
    screenshot_url: null,
    screenshot_urls: [],
    account_label: null,
    market_condition: null,
  }
}

export const defaultTradeInput: TradeInput = createDefaultTradeInput()

export const defaultTradeFilters: TradeFilters = {
  search: '',
  symbol: '',
  setupType: '',
  timeframe: '',
  side: 'all',
  result: 'all',
  mistakeMode: 'all',
  followedPlan: 'all',
  marketCondition: '',
  tag: '',
  mistakeTag: '',
  datePreset: 'all',
  startDate: '',
  endDate: '',
}