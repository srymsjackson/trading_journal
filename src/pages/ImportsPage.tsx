import { useEffect, useState } from 'react'
import { EmptyState } from '../components/EmptyState'
import { MetricCard } from '../components/MetricCard'
import { SectionHeader } from '../components/SectionHeader'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../hooks/useAuth'
import { formatDate } from '../lib/utils'
import { getImportReviewDashboard, type ImportReviewDashboardData } from '../services/imports/read'

function formatTimestamp(value: string | null) {
  if (!value) {
    return 'Not recorded'
  }

  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatReasonLabel(value: string) {
  return value
    .split('_')
    .map((segment) => segment[0]?.toUpperCase() + segment.slice(1))
    .join(' ')
}

export function ImportsPage() {
  const { user } = useAuth()
  const [data, setData] = useState<ImportReviewDashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) {
      setLoading(false)
      setData(null)
      return
    }

    const userId = user.id

    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)

      try {
        const nextData = await getImportReviewDashboard(userId)

        if (!cancelled) {
          setData(nextData)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load import review data.')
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
  }, [user])

  if (loading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading import review...</div>
  }

  if (error) {
    return <div className="panel p-6 text-sm text-negative">{error}</div>
  }

  if (!data) {
    return <div className="panel p-6 text-sm text-text-muted">Import review is unavailable.</div>
  }

  if (data.recentRuns.length === 0 && data.reviewItems.length === 0) {
    return (
      <EmptyState
        title="No import activity yet"
        description="Imports will show up here once CSV or broker executions have moved through the pipeline. This page stays intentionally small: just enough to trust what the importer did."
      />
    )
  }

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="Import review"
        title="Trust the importer"
        description="Imported rows should either land cleanly, surface a reason for review, or stay visibly failed. This page shows the current queue and the latest pipeline outcomes without turning into a separate dashboard."
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Imported Successfully"
          value={String(data.importedSuccessfully)}
          helper="Active imported trades currently in the journal."
          tone="positive"
        />
        <MetricCard
          label="Needs Review"
          value={String(data.needsReview)}
          helper="Ambiguous imports waiting for inspection."
          tone={data.needsReview > 0 ? 'negative' : 'default'}
        />
        <MetricCard
          label="Failed Rows"
          value={String(data.failedRows)}
          helper="Rows that could not be normalized into canonical executions."
          tone={data.failedRows > 0 ? 'negative' : 'default'}
        />
        <MetricCard
          label="Duplicate Rows Skipped"
          value={String(data.duplicateRowsSkipped)}
          helper="Duplicate raw executions skipped by the pipeline."
        />
      </section>

      <section className="panel-strong p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Needs review</p>
        {data.reviewItems.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">No review items are currently pending.</p>
        ) : (
          <div className="mt-5 grid gap-4">
            {data.reviewItems.map((item) => (
              <article key={item.id} className="rounded-2xl border border-border bg-black/10 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={item.source === 'csv' ? 'CSV' : item.source === 'tradovate' ? 'Tradovate' : item.source} tone="neutral" />
                  <StatusBadge label={item.reasonCode === 'csv_row_invalid' ? 'Failed row' : 'Needs review'} tone={item.reasonCode === 'csv_row_invalid' ? 'negative' : 'warning'} />
                  <StatusBadge label={formatReasonLabel(item.reasonCode)} tone="neutral" />
                </div>

                <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
                  <div>
                    <p className="text-base font-medium text-text">{item.message}</p>
                    <p className="mt-2 text-sm leading-6 text-text-muted">
                      {item.symbol ? `${item.symbol}${item.tradeDate ? ` on ${formatDate(item.tradeDate)}` : ''}. ` : ''}
                      {item.executionIds.length > 0
                        ? `${item.executionIds.length} source execution${item.executionIds.length === 1 ? '' : 's'} are attached to this review item.`
                        : 'This issue was raised before the row could become a stored execution.'}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-border bg-black/10 p-4 text-sm text-text-muted">
                    <p>Created</p>
                    <p className="mt-1 text-text">{formatTimestamp(item.createdAt)}</p>
                    <p className="mt-3">Run started</p>
                    <p className="mt-1 text-text">{formatTimestamp(item.runStartedAt)}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="panel p-6">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Recent import runs</p>
        {data.recentRuns.length === 0 ? (
          <p className="mt-4 text-sm text-text-muted">No import runs recorded yet.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="text-text-muted">
                <tr>
                  <th className="px-0 py-2 font-medium">Started</th>
                  <th className="px-3 py-2 font-medium">Source</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Imported</th>
                  <th className="px-3 py-2 font-medium">Review</th>
                  <th className="px-3 py-2 font-medium">Failed</th>
                  <th className="px-3 py-2 font-medium">Duplicates</th>
                </tr>
              </thead>
              <tbody>
                {data.recentRuns.map((run) => (
                  <tr key={run.id} className="border-t border-border/70 text-text">
                    <td className="px-0 py-3">{formatTimestamp(run.startedAt)}</td>
                    <td className="px-3 py-3 uppercase text-text-muted">{run.source}</td>
                    <td className="px-3 py-3">
                      <StatusBadge
                        label={run.status}
                        tone={run.status === 'completed' ? 'positive' : run.status === 'failed' ? 'negative' : 'warning'}
                      />
                    </td>
                    <td className="px-3 py-3">{run.summary?.importedCount ?? 0}</td>
                    <td className="px-3 py-3">{run.summary?.reviewCount ?? 0}</td>
                    <td className="px-3 py-3">{run.summary?.failedCount ?? 0}</td>
                    <td className="px-3 py-3">{run.summary?.duplicateCount ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}