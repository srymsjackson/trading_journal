import { useEffect, useState } from 'react'
import { formatCurrency } from '../../lib/utils'
import { getTradeSourceExecutions, type ImportExecutionViewerItem } from '../../services/imports/read'

interface SourceExecutionViewerProps {
  tradeId: string
  userId: string
}

function formatExecutionTimestamp(value: string) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

export function SourceExecutionViewer({ tradeId, userId }: SourceExecutionViewerProps) {
  const [executions, setExecutions] = useState<ImportExecutionViewerItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)

      try {
        const nextExecutions = await getTradeSourceExecutions(tradeId, userId)

        if (!cancelled) {
          setExecutions(nextExecutions)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load source executions.')
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    void load()

    return () => {
      cancelled = true
    }
  }, [tradeId, userId])

  return (
    <article className="rounded-2xl border border-border bg-black/10 p-5">
      <p className="text-sm font-medium text-text">Source executions</p>
      <p className="mt-2 text-sm leading-6 text-text-muted">
        This shows the raw execution rows linked to the imported trade so you can inspect what the pipeline actually reconstructed.
      </p>

      {loading ? <p className="mt-4 text-sm text-text-muted">Loading source executions...</p> : null}
      {error ? <p className="mt-4 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}
      {!loading && !error && executions.length === 0 ? (
        <p className="mt-4 text-sm text-text-muted">No linked source executions were found.</p>
      ) : null}

      {!loading && !error && executions.length > 0 ? (
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="text-text-muted">
              <tr>
                <th className="px-0 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Side</th>
                <th className="px-3 py-2 font-medium">Qty</th>
                <th className="px-3 py-2 font-medium">Price</th>
                <th className="px-3 py-2 font-medium">Fee</th>
                <th className="px-3 py-2 font-medium">Execution ID</th>
              </tr>
            </thead>
            <tbody>
              {executions.map((execution) => (
                <tr key={execution.id} className="border-t border-border/70 text-text">
                  <td className="px-0 py-3 text-text-muted">{execution.sequence + 1}</td>
                  <td className="px-3 py-3">{formatExecutionTimestamp(execution.executedAt)}</td>
                  <td className="px-3 py-3 uppercase text-text-muted">{execution.side}</td>
                  <td className="px-3 py-3">{execution.quantity}</td>
                  <td className="px-3 py-3">{formatCurrency(execution.price)}</td>
                  <td className="px-3 py-3">{formatCurrency(execution.fee)}</td>
                  <td className="px-3 py-3 font-mono text-xs text-text-muted">{execution.sourceExecutionId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  )
}