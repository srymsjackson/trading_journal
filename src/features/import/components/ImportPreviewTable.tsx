import { StatusBadge } from '../../../components/StatusBadge'
import { formatCurrency, formatPrice, formatQuantity } from '../../../lib/formatters'
import type { ImportPreviewTrade } from '../types/import'

interface ImportPreviewTableProps {
  trades: ImportPreviewTrade[]
  onToggleTrade: (id: string) => void
  onRemoveTrade: (id: string) => void
}

function toneForStatus(status: ImportPreviewTrade['status']) {
  if (status === 'ready') {
    return 'positive'
  }

  if (status === 'duplicate' || status === 'invalid') {
    return 'negative'
  }

  if (status === 'open') {
    return 'warning'
  }

  return 'warning'
}

function toneForConfidence(confidence: ImportPreviewTrade['confidence']) {
  if (confidence === 'high') {
    return 'positive'
  }

  if (confidence === 'low') {
    return 'negative'
  }

  return 'warning'
}

export function ImportPreviewTable({ trades, onToggleTrade, onRemoveTrade }: ImportPreviewTableProps) {
  return (
    <section className="panel overflow-hidden">
      <div className="border-b border-border px-6 py-5">
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Step 4</p>
        <h3 className="mt-2 text-xl font-semibold text-text">Preview reconstructed trades</h3>
        <p className="mt-2 text-sm text-text-muted">Only selected complete non-duplicate trades will be inserted. OPEN trades are retained for review but excluded from PnL and import.</p>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="bg-white/5 text-text-muted">
            <tr>
              <th className="px-5 py-4 font-medium">Import</th>
              <th className="px-5 py-4 font-medium">Date</th>
              <th className="px-5 py-4 font-medium">Symbol</th>
              <th className="px-5 py-4 font-medium">Side</th>
              <th className="px-5 py-4 font-medium">Entry</th>
              <th className="px-5 py-4 font-medium">Exit</th>
              <th className="px-5 py-4 font-medium">Qty</th>
              <th className="px-5 py-4 font-medium">Fees</th>
              <th className="px-5 py-4 font-medium">Gross</th>
              <th className="px-5 py-4 font-medium">Net</th>
              <th className="px-5 py-4 font-medium">Confidence</th>
              <th className="px-5 py-4 font-medium">Warnings</th>
              <th className="px-5 py-4 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {trades.map((trade) => (
              <tr key={trade.id} className="border-t border-border/70 text-text transition hover:bg-white/4">
                <td className="px-5 py-4 align-top">
                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-2 text-sm text-text-muted">
                      <input
                        type="checkbox"
                        checked={trade.selected}
                        disabled={trade.status === 'duplicate' || trade.status === 'invalid' || trade.status === 'open'}
                        onChange={() => onToggleTrade(trade.id)}
                      />
                      Include
                    </label>
                    <StatusBadge label={trade.status} tone={toneForStatus(trade.status)} />
                  </div>
                </td>
                <td className="px-5 py-4 align-top">{trade.tradeDate}</td>
                <td className="px-5 py-4 align-top">
                  <div>
                    <p className="font-medium text-text">{trade.symbol}</p>
                    <p className="mt-1 text-xs text-text-muted">Rows {trade.rowNumbers.join(', ')}</p>
                  </div>
                </td>
                <td className="px-5 py-4 align-top capitalize">{trade.side}</td>
                <td className="px-5 py-4 align-top">{formatPrice(trade.entryPrice, trade.symbol)}</td>
                <td className="px-5 py-4 align-top">{trade.exitPrice === null ? 'OPEN' : formatPrice(trade.exitPrice, trade.symbol)}</td>
                <td className="px-5 py-4 align-top">{formatQuantity(trade.quantity, trade.symbol)}</td>
                <td className="px-5 py-4 align-top">{formatCurrency(trade.fees)}</td>
                <td className="px-5 py-4 align-top">{trade.grossPnl === null ? 'Excluded' : formatCurrency(trade.grossPnl)}</td>
                <td className={`px-5 py-4 align-top font-medium ${trade.netPnl !== null && trade.netPnl >= 0 ? 'text-positive' : 'text-negative'}`}>
                  {trade.netPnl === null ? 'Excluded' : formatCurrency(trade.netPnl)}
                </td>
                <td className="px-5 py-4 align-top">
                  <StatusBadge label={trade.confidence} tone={toneForConfidence(trade.confidence)} />
                </td>
                <td className="px-5 py-4 align-top">
                  <div className="grid gap-2">
                    {trade.status === 'open' ? (
                      <p className="text-xs leading-5 text-warning">
                        Open trade retained: waiting for a closing fill before it can be imported.
                      </p>
                    ) : null}
                    {trade.duplicateMatch ? (
                      <p className="text-xs leading-5 text-negative">
                        {trade.duplicateMatch.kind === 'exact' ? 'Exact duplicate' : 'Possible duplicate'}: {trade.duplicateMatch.symbol} on {trade.duplicateMatch.tradeDate}
                      </p>
                    ) : null}
                    {trade.duplicateMatch ? (
                      <p className="text-xs leading-5 text-text-muted">{trade.duplicateMatch.reason}</p>
                    ) : null}
                    {trade.warnings.length === 0 ? (
                      <p className="text-xs text-text-muted">No warnings</p>
                    ) : (
                      trade.warnings.slice(0, 3).map((warning) => (
                        <p key={warning} className="text-xs leading-5 text-warning">
                          {warning}
                        </p>
                      ))
                    )}
                  </div>
                </td>
                <td className="px-5 py-4 align-top">
                  <div className="grid gap-3">
                    <button
                      type="button"
                      onClick={() => onRemoveTrade(trade.id)}
                      className="rounded-xl border border-border px-3 py-2 text-xs uppercase tracking-[0.16em] text-text-muted transition hover:border-border-strong hover:bg-white/5 hover:text-text"
                    >
                      Remove
                    </button>
                    <details className="rounded-2xl border border-border bg-black/10 p-3 text-xs text-text-muted">
                      <summary className="cursor-pointer text-text">Inspect pairing</summary>
                      <div className="mt-3 grid gap-3">
                        <div>
                          <p className="font-medium text-text">Why confidence is {trade.confidence}</p>
                          {trade.explanations.map((explanation) => (
                            <p key={explanation} className="mt-1 leading-5">{explanation}</p>
                          ))}
                        </div>
                        <div>
                          <p className="font-medium text-text">Raw rows used</p>
                          {trade.sourceRows.map((row) => (
                            <div key={row.rowNumber} className="mt-2 rounded-xl border border-border/70 px-3 py-2">
                              <p>Row {row.rowNumber}: {row.timestamp ?? 'No timestamp'} | {row.side ?? 'N/A'} {row.quantity ?? 'N/A'} @ {row.price ?? 'N/A'}</p>
                              <p className="mt-1">{row.category} | {row.executionState} | {row.orderType ?? 'No type'} | {row.status ?? 'No status'}</p>
                              {row.description ? <p className="mt-1">{row.description}</p> : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    </details>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}