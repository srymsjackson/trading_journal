import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyState } from '../components/EmptyState'
import { SectionHeader } from '../components/SectionHeader'
import { ImportDropzone } from '../features/import/components/ImportDropzone'
import { ImportIssuesPanel } from '../features/import/components/ImportIssuesPanel'
import { ImportPreviewTable } from '../features/import/components/ImportPreviewTable'
import { useTradeImportFlow } from '../features/import/hooks/useTradeImportFlow'
import { useAuth } from '../hooks/useAuth'
import { useTradeCollection } from '../hooks/useTradeCollection'
import { importTradeBatch } from '../services/trades'

export function TradeImportPage() {
  const { user } = useAuth()
  const { trades, loading: tradesLoading, error: tradesError, refresh } = useTradeCollection()
  const {
    parsedFile,
    previewTrades,
    selectedTrades,
    reconstructionIssues,
    loading,
    error,
    loadFile,
    toggleTrade,
    removeTrade,
    reset,
  } = useTradeImportFlow(trades)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSummary, setSaveSummary] = useState<Awaited<ReturnType<typeof importTradeBatch>> | null>(null)

  if (tradesLoading) {
    return <div className="panel p-6 text-sm text-text-muted">Loading trade context...</div>
  }

  if (tradesError) {
    return <div className="panel p-6 text-sm text-negative">{tradesError}</div>
  }

  async function handleImportConfirm() {
    if (!user || selectedTrades.length === 0) {
      return
    }

    setSaving(true)
    setSaveError(null)

    try {
      const importedAt = new Date().toISOString()
      const summary = await importTradeBatch(
        user.id,
        selectedTrades.map((trade) => ({
          ...trade.suggestedTrade,
          imported_at: importedAt,
        })),
      )

      setSaveSummary(summary)
      await refresh()
    } catch (confirmError) {
      setSaveError(confirmError instanceof Error ? confirmError.message : 'Unable to import selected trades.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6">
      <SectionHeader
        eyebrow="CSV import"
        title="Import broker order history without poisoning the journal"
        description="Raw rows are parsed, classified, reconstructed, and previewed before anything is saved. Manual entry stays intact; import is a separate, review-first path."
        actions={
          <div className="flex flex-wrap gap-3">
            <Link to="/trades" className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5">
              Back to trades
            </Link>
            <Link to="/trades/new" className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90">
              Manual entry
            </Link>
          </div>
        }
      />

      <ImportDropzone
        fileName={parsedFile?.fileName ?? null}
        loading={loading}
        supportedNote={parsedFile?.supportedNote ?? 'Phase 1 supports a normalized order-history CSV with timestamp, symbol, side/action, quantity, price, and optional fee, account, type, status, amount, and description columns.'}
        onFileSelected={(file) => {
          setSaveSummary(null)
          void loadFile(file)
        }}
        onReset={() => {
          setSaveSummary(null)
          reset()
        }}
      />

      {error ? <div className="panel p-6 text-sm text-negative">{error}</div> : null}

      {parsedFile ? (
        <>
          <ImportIssuesPanel
            parsedFile={parsedFile}
            reconstructionIssues={reconstructionIssues}
            previewTrades={previewTrades}
            selectedTradesCount={selectedTrades.length}
          />

          {previewTrades.length === 0 ? (
            <EmptyState
              title="No completed trades reconstructed"
              description="The file parsed, but there were no flat-to-flat trades with enough confidence to preview. Check validation issues or try a supported order-history export."
              actionLabel="Choose another file"
              actionHref="/trades/import"
            />
          ) : (
            <>
              <ImportPreviewTable trades={previewTrades} onToggleTrade={toggleTrade} onRemoveTrade={removeTrade} />

              <section className="panel-strong p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.22em] text-accent">Step 5</p>
                    <h3 className="mt-2 text-xl font-semibold text-text">Confirm import</h3>
                    <p className="mt-2 text-sm text-text-muted">
                      {selectedTrades.length} complete trade{selectedTrades.length === 1 ? '' : 's'} selected for insertion. OPEN, duplicate, and invalid candidates stay excluded.
                    </p>
                    {previewTrades.some((trade) => trade.status === 'open') ? (
                      <p className="mt-2 text-sm text-warning">Open trades were retained from the CSV so you can review them, but they will not be imported until a closing fill exists.</p>
                    ) : null}
                    {previewTrades.some((trade) => trade.duplicateMatch?.kind === 'possible') ? (
                      <p className="mt-2 text-sm text-warning">Possible duplicates are still selectable, because repeated same-economics trades can be legitimate. Exact prior imports remain blocked.</p>
                    ) : null}
                  </div>

                  <button
                    type="button"
                    disabled={!user || selectedTrades.length === 0 || saving}
                    onClick={() => void handleImportConfirm()}
                    className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? 'Importing trades...' : 'Import selected trades'}
                  </button>
                </div>

                {saveError ? <p className="mt-4 rounded-2xl border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{saveError}</p> : null}

                {saveSummary ? (
                  <div className="mt-6 grid gap-3 md:grid-cols-4">
                    <div className="rounded-2xl border border-border bg-black/10 p-4">
                      <p className="text-sm text-text-muted">Imported</p>
                      <p className="mt-2 text-2xl font-semibold text-positive">{saveSummary.importedCount}</p>
                    </div>
                    <div className="rounded-2xl border border-border bg-black/10 p-4">
                      <p className="text-sm text-text-muted">Skipped</p>
                      <p className="mt-2 text-2xl font-semibold text-text">{saveSummary.skippedCount}</p>
                    </div>
                    <div className="rounded-2xl border border-border bg-black/10 p-4">
                      <p className="text-sm text-text-muted">Duplicates</p>
                      <p className="mt-2 text-2xl font-semibold text-warning">{saveSummary.duplicateCount}</p>
                    </div>
                    <div className="rounded-2xl border border-border bg-black/10 p-4">
                      <p className="text-sm text-text-muted">Failed</p>
                      <p className="mt-2 text-2xl font-semibold text-negative">{saveSummary.failedCount}</p>
                    </div>
                  </div>
                ) : null}
              </section>
            </>
          )}
        </>
      ) : null}
    </div>
  )
}