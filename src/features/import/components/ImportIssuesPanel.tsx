import { StatusBadge } from '../../../components/StatusBadge'
import type { ImportIssue, ImportPreviewTrade, ParsedImportFile } from '../types/import'

interface ImportIssuesPanelProps {
  parsedFile: ParsedImportFile
  reconstructionIssues: ImportIssue[]
  previewTrades: ImportPreviewTrade[]
  selectedTradesCount: number
}

function issueTone(severity: ImportIssue['severity']) {
  if (severity === 'error') {
    return 'negative'
  }

  if (severity === 'info') {
    return 'neutral'
  }

  return 'warning'
}

export function ImportIssuesPanel({ parsedFile, reconstructionIssues, previewTrades, selectedTradesCount }: ImportIssuesPanelProps) {
  const rowIssues = parsedFile.rows.flatMap((row) => row.issues).filter((issue) => issue.severity !== 'info')
  const allIssues = [...parsedFile.fileIssues, ...rowIssues, ...reconstructionIssues]
  const visibleIssues = allIssues.slice(0, 14)
  const lowConfidenceTrades = previewTrades.filter((trade) => trade.confidence === 'low').length
  const duplicateTrades = previewTrades.filter((trade) => trade.duplicateMatch?.kind === 'exact').length
  const openTrades = previewTrades.filter((trade) => trade.status === 'open').length
  const completeTrades = previewTrades.filter((trade) => trade.lifecycle === 'complete').length
  const skippedTrades = previewTrades.filter((trade) => !trade.selected || trade.status === 'duplicate' || trade.status === 'invalid' || trade.status === 'open').length
  const blockingIssues = allIssues.filter((issue) => issue.severity === 'error').length
  const warningIssues = allIssues.filter((issue) => issue.severity === 'warning').length
  const infoIssues = allIssues.filter((issue) => issue.severity === 'info').length

  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-accent">Step 2</p>
          <h3 className="mt-2 text-xl font-semibold text-text">Parse and validate raw rows</h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <StatusBadge label={`${parsedFile.summary.totalRows} rows`} tone="neutral" />
          <StatusBadge label={`${parsedFile.summary.filledRows} filled`} tone="positive" />
          <StatusBadge label={`${parsedFile.summary.reconstructableRows} reconstructable`} tone="positive" />
          <StatusBadge label={`${completeTrades} complete trades`} tone="positive" />
          <StatusBadge label={`${openTrades} open trades`} tone={openTrades > 0 ? 'warning' : 'neutral'} />
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Blocking errors</p>
          <p className="mt-2 text-2xl font-semibold text-negative">{blockingIssues}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Warnings</p>
          <p className="mt-2 text-2xl font-semibold text-warning">{warningIssues}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Info</p>
          <p className="mt-2 text-2xl font-semibold text-text">{infoIssues}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {Object.entries(parsedFile.summary.categories).map(([category, count]) => (
          <div key={category} className="rounded-2xl border border-border bg-black/10 p-4">
            <p className="text-xs uppercase tracking-[0.16em] text-text-muted">{category.replace(/-/g, ' ')}</p>
            <p className="mt-2 text-2xl font-semibold text-text">{count}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Ignored rows</p>
          <p className="mt-2 text-2xl font-semibold text-text">{parsedFile.summary.ignoredRows}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Assumed filled</p>
          <p className="mt-2 text-2xl font-semibold text-text">{parsedFile.summary.assumedFilledRows}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Unsupported rows</p>
          <p className="mt-2 text-2xl font-semibold text-warning">{parsedFile.summary.unsupportedRows}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Duplicate rows in file</p>
          <p className="mt-2 text-2xl font-semibold text-warning">{parsedFile.summary.duplicateRowsInFile}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Reconstructed trades</p>
          <p className="mt-2 text-2xl font-semibold text-text">{previewTrades.length}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Trade-level rows converted</p>
          <p className="mt-2 text-2xl font-semibold text-text">{parsedFile.summary.tradeLevelRowsConverted}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Low confidence</p>
          <p className="mt-2 text-2xl font-semibold text-negative">{lowConfidenceTrades}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Open trades</p>
          <p className="mt-2 text-2xl font-semibold text-warning">{openTrades}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Duplicates</p>
          <p className="mt-2 text-2xl font-semibold text-warning">{duplicateTrades}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Skipped trades</p>
          <p className="mt-2 text-2xl font-semibold text-text">{skippedTrades}</p>
        </div>
        <div className="rounded-2xl border border-border bg-black/10 p-4">
          <p className="text-xs uppercase tracking-[0.16em] text-text-muted">Ready to import</p>
          <p className="mt-2 text-2xl font-semibold text-positive">{selectedTradesCount}</p>
        </div>
      </div>

      {visibleIssues.length > 0 ? (
        <div className="mt-6 grid gap-3">
          {visibleIssues.map((issue, index) => (
            <article key={`${issue.code}-${issue.rowNumber ?? 'file'}-${index}`} className="rounded-2xl border border-border bg-black/10 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge label={issue.severity} tone={issueTone(issue.severity)} />
                {issue.rowNumber ? <span className="text-xs uppercase tracking-[0.16em] text-text-muted">Row {issue.rowNumber}</span> : null}
              </div>
              <p className="mt-3 text-sm leading-6 text-text">{issue.message}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-sm text-text-muted">No validation issues were found in the supported columns.</p>
      )}
    </section>
  )
}