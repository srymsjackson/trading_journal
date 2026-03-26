export type ImportSource = 'tradovate' | 'csv' | 'tradingview_csv'

export type ImportSide = 'buy' | 'sell'

export type ImportRunMode = 'manual' | 'scheduled' | 'backfill'

export type ImportRunStatus = 'pending' | 'running' | 'completed' | 'failed'

export type ImportCheckpointStrategy = 'execution_watermark_with_lookback'

export type ReviewStatus = 'pending' | 'accepted' | 'rejected' | 'resolved'

export type ImportStatus = 'pending' | 'auto_imported' | 'needs_review' | 'failed'

export type ValidationSeverity = 'warning' | 'error'

export type ReviewSeverity = 'warning' | 'error'

export interface ValidationIssue {
  field: string
  // Stable machine-readable reason for a failed or degraded import field.
  code: string
  // Human-readable explanation that can be shown in a review queue.
  message: string
  severity: ValidationSeverity
}

export interface ValidationResult<T> {
  // The validated value when validation succeeds well enough to continue.
  value: T
  // Validation issues collected while checking the value.
  issues: ValidationIssue[]
}

export interface NormalizationNote {
  field: string
  // Stable machine-readable reason for a normalization adjustment.
  code: string
  // Explains what was normalized, trimmed, defaulted, or inferred.
  message: string
}

export interface NormalizationResult<T> {
  // The normalized value emitted into the shared pipeline.
  value: T
  // Notes describing lossy or important normalization decisions.
  notes: NormalizationNote[]
}

export interface CanonicalExecution {
  source: ImportSource
  // External account identifier from the source system.
  sourceAccountId: string
  // External execution or fill identifier used for deduplication.
  sourceExecutionId: string
  // External order identifier when the source provides one.
  sourceOrderId: string | null
  // External position identifier when the source provides one.
  sourcePositionId: string | null
  symbol: string
  side: ImportSide
  quantity: number
  price: number
  fee: number
  // ISO timestamp for the execution event.
  executedAt: string
  currency: string | null
  // Extra normalized source fields that are useful but not core to all adapters.
  metadata: Record<string, unknown>
  // Raw source payload preserved for auditing and future remapping.
  raw: unknown
}

export interface ImportAccountCheckpoint {
  sourceAccountId: string
  lastSuccessfulSyncAt: string | null
  lastSeenExecutionAt: string | null
  lastSeenExecutionId: string | null
  safeReplayFrom: string | null
  cursor: Record<string, unknown> | null
}

export interface ImportCheckpointState {
  version: 1
  strategy: ImportCheckpointStrategy
  replayWindowMinutes: number
  accounts: Record<string, ImportAccountCheckpoint>
  updatedAt: string | null
}

export interface ImportRunSummary {
  // Number of rows or events fetched from the source.
  fetchedCount: number
  // Number of normalized rows linked to stored execution records for this run.
  persistedCount: number
  // Number of new canonical executions inserted by this run.
  importedCount: number
  // Number of source rows skipped without becoming new executions.
  skippedCount: number
  // Number of duplicate executions skipped by deduplication.
  duplicateCount: number
  // Number of rows or groups that need user review.
  needsReviewCount: number
  // Number of review items created for ambiguous results.
  reviewCount: number
  // Number of executions or drafts that failed import.
  failedCount: number
}

export interface ImportRun {
  id: string
  userId: string
  source: ImportSource
  // Indicates whether this was user-triggered, scheduled, or a history backfill.
  mode: ImportRunMode
  status: ImportRunStatus
  // Optional connection record identifier for linked integrations.
  connectionId: string | null
  // Checkpoint snapshot used to start the sync window.
  checkpointBefore: ImportCheckpointState | null
  // Checkpoint snapshot saved after the run completes.
  checkpointAfter: ImportCheckpointState | null
  startedAt: string
  finishedAt: string | null
  summary: ImportRunSummary | null
  errorMessage: string | null
}

export interface ImportExecution extends CanonicalExecution {
  id: string
  userId: string
  runId: string
  connectionId: string | null
  status: ImportStatus
  // Stable key derived from source identifiers for idempotent inserts.
  dedupKey: string
  // Validation issues attached to this normalized execution.
  validationIssues: ValidationIssue[]
  // Notes describing any normalization adjustments applied before storage.
  normalizationNotes: NormalizationNote[]
  createdAt: string
}

export interface TradeExecutionLink {
  id: string
  userId: string
  // Journal trade identifier created or updated by the import pipeline.
  tradeId: string
  // Stored canonical execution that contributed to the journal trade.
  importExecutionId: string
  // Preserves execution ordering inside a reconstructed trade lifecycle.
  sequence: number
  createdAt: string
}

export interface ImportReviewItem {
  id: string
  userId: string
  runId: string
  connectionId: string | null
  reviewDedupKey: string
  source: ImportSource
  status: ReviewStatus
  severity: ReviewSeverity
  // Stable machine-readable code for the review reason.
  reasonCode: string
  // Human-readable summary for the review queue.
  message: string
  // Arbitrary details needed to inspect or resolve the item later.
  payload: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface ReconstructedTradeDraft {
  // Internal grouping key used during reconstruction and review payloads.
  draftKey: string
  // Stable identity derived from the underlying executions, not grouping heuristics.
  externalTradeKey: string
  userId: string
  source: ImportSource
  sourceAccountId: string
  symbol: string
  // Journal-compatible direction inferred from the execution group.
  side: 'long' | 'short'
  // First execution timestamp in the grouped trade lifecycle.
  openedAt: string
  // Final execution timestamp in the grouped trade lifecycle.
  closedAt: string
  // Date portion used for journal trade placement.
  tradeDate: string
  // Optional time portion used for journal sorting and display.
  tradeTime: string | null
  quantity: number
  entryPrice: number
  exitPrice: number
  fees: number
  // Optional because some sources may require additional enrichment before PnL is final.
  grossPnl: number | null
  // Optional because some sources may require additional enrichment before PnL is final.
  netPnl: number | null
  // Executions that were grouped into this trade candidate.
  executionIds: string[]
  // Adapter-provided metadata that can seed journal defaults on first import.
  metadata: Record<string, unknown>
  // Warnings surfaced to the review queue or import logs.
  warnings: string[]
}

export interface ReconstructionResult {
  status: ImportStatus
  userId: string
  source: ImportSource
  // Draft trade candidate produced by grouping canonical executions.
  draft: ReconstructedTradeDraft | null
  // Issues that explain why a candidate needs review or failed.
  issues: ValidationIssue[]
  // Links between the draft trade and its source executions.
  links: Array<Pick<TradeExecutionLink, 'importExecutionId' | 'sequence'>>
}