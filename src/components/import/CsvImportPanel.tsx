import { useState } from 'react'
import { importCsvFile } from '../../services/imports'

interface CsvImportPanelProps {
  userId: string
  onImported: () => Promise<void>
}

export function CsvImportPanel({ userId, onImported }: CsvImportPanelProps) {
  const [file, setFile] = useState<File | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!file) {
      setError('Choose a CSV file to import.')
      return
    }

    setSubmitting(true)
    setError(null)
    setStatus(null)

    try {
      const result = await importCsvFile(userId, file)
      await onImported()
      setStatus(
        `${result.tradesImported} trade${result.tradesImported === 1 ? '' : 's'} imported, ${result.summary.duplicateCount} duplicate execution${result.summary.duplicateCount === 1 ? '' : 's'} skipped, ${result.reviewItemsCreated} review item${result.reviewItemsCreated === 1 ? '' : 's'} created.`,
      )
      setFile(null)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'CSV import failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="mt-5 grid gap-4" onSubmit={handleSubmit}>
      <div className="rounded-2xl border border-border bg-black/10 p-4">
        <p className="text-sm text-text">Upload a broker-agnostic CSV</p>
        <p className="mt-2 text-sm leading-6 text-text-muted">
          The file is normalized into canonical executions first, then reconstructed and journaled through the same import pipeline that broker adapters will use later.
        </p>
      </div>

      <label className="grid gap-2 text-sm text-text-muted">
        <span>CSV file</span>
        <input
          className="form-control"
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        <button
          className="rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          type="submit"
          disabled={submitting}
        >
          {submitting ? 'Importing CSV...' : 'Import CSV'}
        </button>
        {file ? <p className="text-sm text-text-muted">{file.name}</p> : null}
      </div>

      {status ? <p className="rounded-2xl border border-positive/40 bg-positive/10 px-4 py-3 text-sm text-positive">{status}</p> : null}
      {error ? <p className="rounded-2xl border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p> : null}
    </form>
  )
}