import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  CanonicalExecution,
  ImportExecution,
  ImportCheckpointState,
  ImportRunMode,
  ImportRunSummary,
  ImportSource,
  ReconstructionResult,
} from '../../../types/import'
import { buildCheckpointAfter, createEmptyCheckpointState } from '../checkpoints'
import { markImportConnectionError, updateImportConnectionCheckpoint } from '../repository/importConnectionsRepo'
import { createImportRun, completeImportRun, failImportRun } from '../repository/importRunsRepo'
import {
  findImportExecutionsByDedupKeys,
  insertImportExecutions,
  updateImportExecutionStatus,
  type NewImportExecutionRecord,
} from '../repository/importExecutionsRepo'
import { createImportReviewItems } from '../repository/importReviewRepo'
import { upsertTradeExecutionLinks } from '../repository/tradeExecutionLinksRepo'
import { reconstructTrades } from '../reconstruction/tradeReconstruction'
import { upsertJournalTrade } from '../upsert/journalTradeUpsert'
import { buildExecutionDedupKey, buildExecutionReviewDedupKey, buildFailedRowReviewDedupKey } from './importKeys'

interface FailedImportRow {
  rowNumber: number
  values: Record<string, string>
  issues: Array<{ code: string; message: string; field: string; severity: 'warning' | 'error' }>
}

export interface ImportPipelineInput {
  userId: string
  source: ImportSource
  mode?: ImportRunMode
  connectionId?: string | null
  checkpoint?: ImportCheckpointState | null
  replayWindowMinutes?: number
  polledAccountIds?: string[]
  supabaseClient?: SupabaseClient
  executions: CanonicalExecution[]
  failedRows: FailedImportRow[]
}

export interface ImportPipelineResult {
  summary: ImportRunSummary
  tradesImported: number
  reviewItemsCreated: number
}

async function persistExecutions(
  userId: string,
  runId: string,
  connectionId: string | null,
  executions: CanonicalExecution[],
  supabaseClient?: SupabaseClient,
) {
  const uniqueExecutionsByKey = new Map<string, CanonicalExecution>()

  for (const execution of executions) {
    uniqueExecutionsByKey.set(buildExecutionDedupKey(execution), execution)
  }

  const uniqueExecutions = Array.from(uniqueExecutionsByKey.values())
  const dedupKeys = uniqueExecutions.map((execution) => buildExecutionDedupKey(execution))
  const existingExecutions = await findImportExecutionsByDedupKeys(userId, dedupKeys, supabaseClient)
  const existingByKey = new Map(existingExecutions.map((execution) => [execution.dedupKey, execution]))

  const newRecords: NewImportExecutionRecord[] = uniqueExecutions
    .filter((execution) => !existingByKey.has(buildExecutionDedupKey(execution)))
    .map((execution) => ({
      userId,
      runId,
      connectionId,
      execution,
      dedupKey: buildExecutionDedupKey(execution),
    }))

  const insertedExecutions = await insertImportExecutions(newRecords, supabaseClient)
  const allStoredExecutions = await findImportExecutionsByDedupKeys(userId, dedupKeys, supabaseClient)
  const storedByKey = new Map<string, ImportExecution>()

  for (const execution of allStoredExecutions) {
    storedByKey.set(execution.dedupKey, execution)
  }

  const storedExecutions = dedupKeys
    .map((dedupKey) => storedByKey.get(dedupKey))
    .filter((execution): execution is ImportExecution => Boolean(execution))

  return {
    storedExecutions,
    duplicateCount: executions.length - newRecords.length,
    insertedCount: insertedExecutions.length,
  }
}

async function createFailedRowReviewItems(
  userId: string,
  runId: string,
  source: ImportSource,
  connectionId: string | null,
  failedRows: FailedImportRow[],
  supabaseClient?: SupabaseClient,
) {
  return createImportReviewItems(
    failedRows.map((row) => ({
      userId,
      runId,
      connectionId,
      reviewDedupKey: buildFailedRowReviewDedupKey(source, row.rowNumber, row.values, row.issues),
      source,
      severity: 'error',
      reasonCode: `${source}_row_invalid`,
      message: `${source} row ${row.rowNumber} could not be normalized.`,
      payload: {
        rowNumber: row.rowNumber,
        values: row.values,
        issues: row.issues,
      },
    })),
    supabaseClient,
  )
}

async function handleReconstructionResults(
  runId: string,
  connectionId: string | null,
  results: ReconstructionResult[],
  supabaseClient?: SupabaseClient,
) {
  let tradesImported = 0
  let reviewItemsCreated = 0

  for (const result of results) {
    if (result.status === 'auto_imported' && result.draft) {
      const trade = await upsertJournalTrade(result, supabaseClient)
      await upsertTradeExecutionLinks(
        result.links.map((link) => ({
          userId: result.draft!.userId,
          tradeId: trade.id,
          importExecutionId: link.importExecutionId,
          sequence: link.sequence,
        })),
        supabaseClient,
      )
      await updateImportExecutionStatus(result.draft.executionIds, 'auto_imported', supabaseClient)
      tradesImported += 1
      continue
    }

    const executionIds = result.links.map((link) => link.importExecutionId)
    await updateImportExecutionStatus(executionIds, result.status, supabaseClient)
    await createImportReviewItems([
      {
        userId: result.userId,
        runId,
        connectionId,
        reviewDedupKey: buildExecutionReviewDedupKey(
          result.source,
          executionIds,
          result.issues,
        ),
        source: result.source,
        severity: result.status === 'failed' ? 'error' : 'warning',
        reasonCode: result.issues[0]?.code ?? 'reconstruction_needs_review',
        message: result.issues[0]?.message ?? 'Imported executions need review before journaling.',
        payload: {
          issues: result.issues,
          executionIds,
          draft: result.draft,
        },
      },
    ], supabaseClient)
    reviewItemsCreated += 1
  }

  return {
    tradesImported,
    reviewItemsCreated,
  }
}

export async function runImportPipeline(input: ImportPipelineInput): Promise<ImportPipelineResult> {
  const checkpointBefore = input.checkpoint ?? createEmptyCheckpointState(input.replayWindowMinutes)
  const supabaseClient = input.supabaseClient
  const run = await createImportRun({
    userId: input.userId,
    source: input.source,
    mode: input.mode ?? 'manual',
    connectionId: input.connectionId ?? null,
    checkpointBefore,
  }, supabaseClient)
  const summary: ImportRunSummary = {
    fetchedCount: input.executions.length + input.failedRows.length,
    persistedCount: 0,
    importedCount: 0,
    skippedCount: 0,
    duplicateCount: 0,
    needsReviewCount: 0,
    reviewCount: 0,
    failedCount: 0,
  }

  try {
    const failedRowItems = await createFailedRowReviewItems(
      input.userId,
      run.id,
      input.source,
      input.connectionId ?? null,
      input.failedRows,
      supabaseClient,
    )
    summary.failedCount = input.failedRows.length
    summary.needsReviewCount = failedRowItems.length
    summary.reviewCount = failedRowItems.length

    const { storedExecutions, duplicateCount, insertedCount } = await persistExecutions(
      input.userId,
      run.id,
      input.connectionId ?? null,
      input.executions,
      supabaseClient,
    )
    summary.persistedCount = storedExecutions.length
    summary.importedCount = insertedCount
    summary.skippedCount = duplicateCount
    summary.duplicateCount = duplicateCount

    const reconstructionResults = reconstructTrades(storedExecutions)
    const { tradesImported, reviewItemsCreated } = await handleReconstructionResults(
      run.id,
      input.connectionId ?? null,
      reconstructionResults,
      supabaseClient,
    )
    summary.needsReviewCount = failedRowItems.length + reviewItemsCreated
    summary.reviewCount = failedRowItems.length + reviewItemsCreated
    const finishedAt = new Date().toISOString()
    const checkpointAfter = buildCheckpointAfter({
      previousCheckpoint: checkpointBefore,
      executions: storedExecutions,
      polledAccountIds: input.polledAccountIds,
      completedAt: finishedAt,
      replayWindowMinutes: input.replayWindowMinutes,
    })

    await completeImportRun({
      runId: run.id,
      summary,
      checkpointAfter,
      finishedAt,
    }, supabaseClient)

    if (input.connectionId) {
      await updateImportConnectionCheckpoint({
        connectionId: input.connectionId,
        userId: input.userId,
        checkpoint: checkpointAfter,
        completedAt: finishedAt,
      }, supabaseClient)
    }

    return {
      summary,
      tradesImported,
      reviewItemsCreated: failedRowItems.length + reviewItemsCreated,
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Import failed unexpectedly.'
    const finishedAt = new Date().toISOString()

    await failImportRun({
      runId: run.id,
      errorMessage,
      summary,
      finishedAt,
    }, supabaseClient)

    if (input.connectionId) {
      await markImportConnectionError({
        connectionId: input.connectionId,
        userId: input.userId,
        errorMessage,
      }, supabaseClient)
    }

    throw error
  }
}