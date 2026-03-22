import { useEffect } from 'react'
import { loadSupabaseInstrumentRegistry, resetRuntimeInstrumentRegistry } from '../lib/instruments'
import { useAuth } from './useAuth'

export function InstrumentRegistryBootstrap() {
  const { authConfigured, loading, user } = useAuth()

  useEffect(() => {
    if (!authConfigured || loading) {
      return
    }

    if (!user) {
      resetRuntimeInstrumentRegistry()
      return
    }

    void loadSupabaseInstrumentRegistry().catch(() => {
      // Keep the app usable with the static fallback if the runtime registry cannot load.
    })
  }, [authConfigured, loading, user?.id])

  return null
}