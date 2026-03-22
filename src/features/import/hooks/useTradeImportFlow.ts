import { useEffect, useMemo, useState } from 'react'
import { loadSupabaseInstrumentRegistry } from '../../../lib/instruments'
import type { TradeRecord } from '../../../types/trade'
import { mapCandidatesToPreviewTrades } from '../mappers/toImportPreviewTrades'
import { parseGenericOrderHistoryCsv } from '../parsers/genericOrderHistoryParser'
import { reconstructTrades } from '../reconstruction/reconstructTrades'
import type { ImportIssue, ImportPreviewTrade, ParsedImportFile } from '../types/import'
import { applyDuplicateMatches } from '../utils/duplicateDetection'

function normalizePreviewTrades(previewTrades: ImportPreviewTrade[], existingTrades: TradeRecord[]) {
  return applyDuplicateMatches(previewTrades, existingTrades)
}

export function useTradeImportFlow(existingTrades: TradeRecord[]) {
  const [parsedFile, setParsedFile] = useState<ParsedImportFile | null>(null)
  const [previewTrades, setPreviewTrades] = useState<ImportPreviewTrade[]>([])
  const [reconstructionIssues, setReconstructionIssues] = useState<ImportIssue[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPreviewTrades((current) => normalizePreviewTrades(current, existingTrades))
  }, [existingTrades])

  const selectedTrades = useMemo(
    () => previewTrades.filter((trade) => trade.selected && trade.status !== 'duplicate' && trade.status !== 'invalid' && trade.status !== 'open'),
    [previewTrades],
  )

  async function loadFile(file: File) {
    setLoading(true)
    setError(null)

    try {
      await loadSupabaseInstrumentRegistry()
      const text = await file.text()
      const parsed = parseGenericOrderHistoryCsv(text, file.name)
      const reconstruction = reconstructTrades(parsed.rows)
      const preview = normalizePreviewTrades(mapCandidatesToPreviewTrades(reconstruction.trades), existingTrades)

      setParsedFile(parsed)
      setPreviewTrades(preview)
      setReconstructionIssues(reconstruction.issues)
    } catch (loadError) {
      setParsedFile(null)
      setPreviewTrades([])
      setReconstructionIssues([])
      setError(loadError instanceof Error ? loadError.message : 'Unable to read the CSV file.')
    } finally {
      setLoading(false)
    }
  }

  function toggleTrade(id: string) {
    setPreviewTrades((current) =>
      current.map((trade) => {
        if (trade.id !== id || trade.status === 'duplicate' || trade.status === 'invalid' || trade.status === 'open') {
          return trade
        }

        return {
          ...trade,
          selected: !trade.selected,
        }
      }),
    )
  }

  function removeTrade(id: string) {
    setPreviewTrades((current) =>
      current.map((trade) =>
        trade.id === id
          ? {
              ...trade,
              selected: false,
            }
          : trade,
      ),
    )
  }

  function reset() {
    setParsedFile(null)
    setPreviewTrades([])
    setReconstructionIssues([])
    setError(null)
  }

  return {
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
  }
}