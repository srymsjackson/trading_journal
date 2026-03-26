import { useEffect, useState } from 'react'
import { backfillTradovateConnection } from '../../services/imports'
import { getTradovateConnection, type TradovateConnectionSummary } from '../../services/imports/read'

interface TradovateImportPanelProps {
  userId: string
  onImported: () => Promise<void>
}

export function TradovateImportPanel({ userId, onImported }: TradovateImportPanelProps) {
  const [connection, setConnection] = useState<TradovateConnectionSummary | null>(null)
  const [loadingConnection, setLoadingConnection] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function loadConnection() {
      setLoadingConnection(true)
      setError(null)

      try {
        const nextConnection = await getTradovateConnection(userId)

        if (!cancelled) {
          setConnection(nextConnection)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load Tradovate connection.')
        }
      } finally {
        if (!cancelled) {
          setLoadingConnection(false)
        }
      }
    }

    void loadConnection()

    return () => {
      cancelled = true
    }
  }, [userId])

  async function handleImport() {
    if (!connection) {
      return
    }

    setSubmitting(true)
    setStatus(null)
    setError(null)

    try {
      const result = await backfillTradovateConnection(userId, {
        connectionId: connection.id,
      })

      await onImported()
      setStatus(
        `${result.tradesImported} trade${result.tradesImported === 1 ? '' : 's'} imported, ${result.summary.duplicateCount} duplicate execution${result.summary.duplicateCount === 1 ? '' : 's'} skipped, ${result.reviewItemsCreated} review item${result.reviewItemsCreated === 1 ? '' : 's'} created.`,
      )
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Tradovate import failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mt-5 grid gap-4">
      <div className="rounded-2xl border border-border bg-black/10 p-4">
        <p className="text-sm text-text">Fetch historical fills from Tradovate</p>
        <p className="mt-2 text-sm leading-6 text-text-muted">
          This uses the existing import pipeline. Tradovate fills are normalized into canonical executions first, then reconstructed, reviewed, and journaled like any other source.
        </p>
      </div>

      {loadingConnection ? <p className="text-sm text-text-muted">Checking Tradovate connection...</p> : null}
      {!loadingConnection && !connection ? <p className="text-sm text-text-muted">No Tradovate connection configured</p> : null}
      {!loadingConnection && connection ? (
        <div className="rounded-2xl border border-border bg-black/10 p-4 text-sm text-text-muted">
          <p>Connection</p>
          <p className="mt-1 text-text">{connection.label}</p>
          <p className="mt-3">Status</p>
          <p className="mt-1 text-text capitalize">{connection.status}</p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <button
          className="rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          type="button"
          onClick={() => {
            void handleImport()
          }}
          disabled={loadingConnection || !connection || submitting}
        >
          {submitting ? 'Importing from Tradovate...' : 'Import from Tradovate'}
        </button>
      </div>

      {status ? <p className="rounded-2xl border border-positive/40 bg-positive/10 px-4 py-3 text-sm text-positive">{status}</p> : null}
      {error ? <p className="rounded-2xl border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}
    </div>
  )
}