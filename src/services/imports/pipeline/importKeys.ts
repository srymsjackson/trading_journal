import type { CanonicalExecution, ImportExecution, ReconstructedTradeDraft, ValidationIssue } from '../../../types/import'

// Stable execution dedup key used for retries, polling, and backfills.
export function buildExecutionDedupKey(execution: CanonicalExecution) {
  return [execution.source, execution.sourceAccountId, execution.sourceExecutionId].join('|')
}

// Stable trade identity used for idempotent upsert of reconstructed journal trades.
export function buildImportedTradeIdentity(draft: ReconstructedTradeDraft) {
  return {
    importSource: draft.source,
    externalAccountId: draft.sourceAccountId,
    externalTradeKey: draft.externalTradeKey,
  }
}

// Stable trade identity for a reconstructed lifecycle. If the same execution set is reprocessed,
// the resulting journal trade identity stays the same even if grouping internals improve.
export function buildExecutionSetTradeKey(executions: Array<Pick<ImportExecution, 'dedupKey'>>) {
  return executions
    .map((execution) => execution.dedupKey)
    .sort((left, right) => left.localeCompare(right))
    .join('||')
}

export function buildFailedRowReviewDedupKey(
  source: CanonicalExecution['source'],
  rowNumber: number,
  values: Record<string, string>,
  issues: ValidationIssue[],
) {
  const normalizedValues = Object.entries(values)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${value}`)
    .join('|')
  const issueKey = issues.map((issue) => `${issue.field}:${issue.code}`).sort().join('|')

  return [source, 'row', rowNumber, normalizedValues, issueKey].join('::')
}

export function buildExecutionReviewDedupKey(
  source: CanonicalExecution['source'],
  executionKeys: string[],
  issues: ValidationIssue[],
) {
  const normalizedExecutionKeys = [...executionKeys].sort((left, right) => left.localeCompare(right)).join('|')
  const issueKey = issues.map((issue) => `${issue.field}:${issue.code}`).sort().join('|')

  return [source, 'execution-review', normalizedExecutionKeys, issueKey].join('::')
}