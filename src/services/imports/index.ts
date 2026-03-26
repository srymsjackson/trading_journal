import { adaptCsvFile } from './adapters/csv/csvAdapter'
import { adaptTradovateSnapshot } from './adapters/tradovate/tradovateAdapter'
import { fetchTradovateSnapshot } from './integrations/tradovate/service'
import type { TradovateSyncRequest } from './integrations/tradovate/types'
import { runImportPipeline } from './pipeline/importPipeline'

export async function importCsvFile(userId: string, file: File) {
  const text = await file.text()
  const adapted = adaptCsvFile(text, { fileName: file.name })

  return runImportPipeline({
    userId,
    source: 'csv',
    mode: 'manual',
    executions: adapted.executions,
    failedRows: adapted.failedRows,
  })
}

export async function importTradovateConnection(userId: string, request: TradovateSyncRequest) {
  const snapshot = await fetchTradovateSnapshot(request)
  const adapted = adaptTradovateSnapshot(snapshot)

  return runImportPipeline({
    userId,
    source: 'tradovate',
    mode: request.mode,
    connectionId: request.connectionId,
    checkpoint: snapshot.checkpoint,
    polledAccountIds: snapshot.polledAccountIds,
    executions: adapted.executions,
    failedRows: adapted.failedRows,
  })
}

export async function backfillTradovateConnection(
  userId: string,
  request: Omit<TradovateSyncRequest, 'mode'>,
) {
  return importTradovateConnection(userId, {
    ...request,
    mode: 'backfill',
  })
}

export async function pollTradovateConnectionIncremental(
  userId: string,
  request: Omit<TradovateSyncRequest, 'mode' | 'fromTimestamp' | 'toTimestamp'>,
) {
  return importTradovateConnection(userId, {
    ...request,
    mode: 'scheduled',
  })
}