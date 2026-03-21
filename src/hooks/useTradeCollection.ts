import { useEffect, useState } from 'react'
import type { TradeRecord } from '../types/trade'
import { useAuth } from './useAuth'
import { listTrades } from '../services/trades'

export function useTradeCollection() {
  const { user, authConfigured } = useAuth()
  const [trades, setTrades] = useState<TradeRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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
      setTrades(nextTrades)
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : 'Unable to load trades.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [authConfigured, user?.id])

  return {
    trades,
    loading,
    error,
    refresh,
  }
}