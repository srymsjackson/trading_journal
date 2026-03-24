import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { defaultTradeFilters } from '../constants/trading'
import { describeTradeFilters, filterTrades } from '../services/analytics'
import { listTrades } from '../services/trades'
import type { TradeFilters, TradeRecord } from '../types/trade'
import { useAuth } from './useAuth'

interface FilterOptions {
  symbols: string[]
  setups: string[]
  timeframes: string[]
  marketConditions: string[]
  tags: string[]
  mistakeTags: string[]
}

interface TradeWorkspaceContextValue {
  trades: TradeRecord[]
  filteredTrades: TradeRecord[]
  loading: boolean
  error: string | null
  filters: TradeFilters
  filterOptions: FilterOptions
  scopeLabel: string
  scopeDescription: string
  activeFilterLabels: string[]
  refresh: () => Promise<void>
  setFilters: React.Dispatch<React.SetStateAction<TradeFilters>>
  setFilter: <K extends keyof TradeFilters>(field: K, value: TradeFilters[K]) => void
  resetFilters: () => void
  addTradeRecord: (trade: TradeRecord) => void
  replaceTradeRecord: (trade: TradeRecord) => void
  removeTradeRecord: (id: string) => void
}

const TradeWorkspaceContext = createContext<TradeWorkspaceContextValue | undefined>(undefined)

function uniqueValues(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((left, right) => left.localeCompare(right))
}

export function TradeWorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, authConfigured } = useAuth()
  const [trades, setTrades] = useState<TradeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<TradeFilters>(defaultTradeFilters)

  async function refresh() {
    if (!authConfigured || !user) {
      setTrades([])
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const nextTrades = await listTrades(user.id)
      startTransition(() => {
        setTrades(nextTrades)
      })
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Unable to load trades.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [authConfigured, user?.id])

  const filteredTrades = useMemo(() => filterTrades(trades, filters), [filters, trades])
  const scope = useMemo(() => describeTradeFilters(filters), [filters])

  const filterOptions = useMemo<FilterOptions>(() => {
    return {
      symbols: uniqueValues(trades.map((trade) => trade.symbol)),
      setups: uniqueValues(trades.map((trade) => trade.setup_type)),
      timeframes: uniqueValues(trades.map((trade) => trade.timeframe)),
      marketConditions: uniqueValues(trades.map((trade) => trade.market_condition ?? '')),
      tags: uniqueValues(trades.flatMap((trade) => trade.tags)),
      mistakeTags: uniqueValues(
        trades.flatMap((trade) =>
          trade.mistake_tags.length > 0
            ? trade.mistake_tags
            : trade.mistake_type
              ? [trade.mistake_type]
              : [],
        ),
      ),
    }
  }, [trades])

  const value = useMemo<TradeWorkspaceContextValue>(() => {
    return {
      trades,
      filteredTrades,
      loading,
      error,
      filters,
      filterOptions,
      scopeLabel: scope.label,
      scopeDescription: scope.description,
      activeFilterLabels: scope.filters,
      refresh,
      setFilters,
      setFilter(field, nextValue) {
        setFilters((current) => ({ ...current, [field]: nextValue }))
      },
      resetFilters() {
        setFilters(defaultTradeFilters)
      },
      addTradeRecord(trade) {
        setTrades((current) => [trade, ...current])
      },
      replaceTradeRecord(trade) {
        setTrades((current) => current.map((existing) => (existing.id === trade.id ? trade : existing)))
      },
      removeTradeRecord(id) {
        setTrades((current) => current.filter((trade) => trade.id !== id))
      },
    }
  }, [error, filterOptions, filteredTrades, filters, loading, scope.description, scope.filters, scope.label, trades])

  return <TradeWorkspaceContext.Provider value={value}>{children}</TradeWorkspaceContext.Provider>
}

export function useTradeWorkspace() {
  const context = useContext(TradeWorkspaceContext)

  if (!context) {
    throw new Error('useTradeWorkspace must be used inside TradeWorkspaceProvider.')
  }

  return context
}
