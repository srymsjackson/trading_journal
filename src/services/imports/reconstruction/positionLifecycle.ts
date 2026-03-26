import type {
  ImportExecution,
  ReconstructionResult,
  ReconstructedTradeDraft,
  ValidationIssue,
} from '../../../types/import'
import type { ExecutionGroup } from './executionGrouping'
import { buildExecutionSetTradeKey } from '../pipeline/importKeys'

const quantityTolerance = 0.00000001

interface LifecycleTotals {
  totalQuantity: number
  weightedNotional: number
}

function buildIssue(field: string, code: string, message: string, severity: 'warning' | 'error' = 'warning'): ValidationIssue {
  return {
    field,
    code,
    message,
    severity,
  }
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}

function addExecution(totals: LifecycleTotals, execution: ImportExecution) {
  totals.totalQuantity += execution.quantity
  totals.weightedNotional += execution.quantity * execution.price
}

function getWeightedAverage(totals: LifecycleTotals) {
  if (totals.totalQuantity <= quantityTolerance) {
    return 0
  }

  return totals.weightedNotional / totals.totalQuantity
}

function hasMissingFee(executions: ImportExecution[]) {
  return executions.some((execution) => execution.metadata.fee_missing === true)
}

function getPreferredMetadata(executions: ImportExecution[]) {
  const keys = ['trade_date', 'trade_time', 'timeframe', 'setup_type', 'account_label', 'market_condition']
  const metadata: Record<string, unknown> = {}

  for (const key of keys) {
    const match = executions.find((execution) => {
      const value = execution.metadata[key]
      return typeof value === 'string' && value.trim().length > 0
    })

    if (match) {
      metadata[key] = match.metadata[key]
    }
  }

  return metadata
}

function buildReviewResult(group: ExecutionGroup, issues: ValidationIssue[]): ReconstructionResult {
  return {
    status: 'needs_review',
    userId: group.userId,
    source: group.source,
    draft: null,
    issues,
    links: group.executions.map((execution, index) => ({
      importExecutionId: execution.id,
      sequence: index,
    })),
  }
}

function buildWarnings(entryExecutions: ImportExecution[], exitExecutions: ImportExecution[]) {
  const warnings: string[] = []

  if (entryExecutions.length > 1) {
    warnings.push('Trade entry was reconstructed from multiple fills.')
  }

  if (exitExecutions.length > 1) {
    warnings.push('Trade exit was reconstructed from multiple fills.')
  }

  if (entryExecutions.length > 1 || exitExecutions.length > 1) {
    warnings.push('Weighted average prices were used across partial fills.')
  }

  return warnings
}

// Assumptions:
// - A position lifecycle starts with the first execution in the group.
// - Same-side executions add to the position and may occur before or after partial exits when the
//   source provides an explicit position identifier.
// - The trade is closed only when net open quantity returns to zero exactly once at the end.
// - If the sequence overshoots through zero, reopens after flat, or depends on missing fee data,
//   the engine sends it to review instead of guessing.
export function analyzeExecutionGroup(group: ExecutionGroup): ReconstructionResult {
  const issues: ValidationIssue[] = []
  const entryTotals: LifecycleTotals = { totalQuantity: 0, weightedNotional: 0 }
  const exitTotals: LifecycleTotals = { totalQuantity: 0, weightedNotional: 0 }
  const entryExecutions: ImportExecution[] = []
  const exitExecutions: ImportExecution[] = []
  const openingExecution = group.executions[0]
  const openingSide = openingExecution.side
  let openQuantity = 0
  let hasSeenExit = false
  let closedAt: string | null = null

  if (hasMissingFee(group.executions)) {
    issues.push(
      buildIssue('fee', 'missing_fee_data', 'One or more executions are missing fee data required for correct net PnL.'),
    )
  }

  for (const execution of group.executions) {
    const isEntry = execution.side === openingSide

    if (!group.hasPositionScope && hasSeenExit && isEntry) {
      issues.push(
        buildIssue(
          'sourcePositionId',
          'broken_grouping_confidence',
          'An unscoped execution group resumed adding to the position after exits started.',
        ),
      )
      break
    }

    if (isEntry) {
      if (closedAt !== null) {
        issues.push(
          buildIssue(
            'executions',
            'multiple_lifecycles_same_group',
            'Executions reopened after the position had already closed.',
          ),
        )
        break
      }

      openQuantity += execution.quantity
      entryExecutions.push(execution)
      addExecution(entryTotals, execution)
      continue
    }

    hasSeenExit = true

    if (openQuantity <= quantityTolerance) {
      issues.push(
        buildIssue(
          'executions',
          'incomplete_history_window',
          'The execution sequence starts with a closing action before an opening position is visible.',
        ),
      )
      break
    }

    if (execution.quantity > openQuantity + quantityTolerance) {
      issues.push(
        buildIssue(
          'quantity',
          'reversal_in_one_order',
          'An exit execution exceeded the current open quantity and would reverse the position.',
        ),
      )
      break
    }

    openQuantity -= execution.quantity
    exitExecutions.push(execution)
    addExecution(exitTotals, execution)

    if (openQuantity <= quantityTolerance) {
      openQuantity = 0
      closedAt = execution.executedAt
    }
  }

  if (entryExecutions.length === 0) {
    issues.push(buildIssue('executions', 'missing_entries', 'No opening executions were available for reconstruction.'))
  }

  if (exitExecutions.length === 0) {
    issues.push(buildIssue('executions', 'open_position', 'The execution group never closed the position.'))
  }

  if (openQuantity > quantityTolerance) {
    issues.push(
      buildIssue('executions', 'incomplete_history_window', 'The execution group ended before the position fully closed.'),
    )
  }

  if (issues.length > 0 || !closedAt) {
    return buildReviewResult(group, issues)
  }

  const entryPrice = getWeightedAverage(entryTotals)
  const exitPrice = getWeightedAverage(exitTotals)
  const quantity = Math.min(entryTotals.totalQuantity, exitTotals.totalQuantity)
  const fees = sum(group.executions.map((execution) => execution.fee))
  const side = openingSide === 'buy' ? 'long' : 'short'
  const grossPnl = side === 'long' ? (exitPrice - entryPrice) * quantity : (entryPrice - exitPrice) * quantity
  const metadata = getPreferredMetadata(group.executions)
  const tradeDate =
    typeof metadata.trade_date === 'string' && metadata.trade_date.trim().length > 0
      ? metadata.trade_date
      : openingExecution.executedAt.slice(0, 10)
  const tradeTime =
    typeof metadata.trade_time === 'string' && metadata.trade_time.trim().length > 0
      ? metadata.trade_time
      : openingExecution.executedAt.slice(11, 16)
  const draft: ReconstructedTradeDraft = {
    draftKey: group.groupKey,
    externalTradeKey: buildExecutionSetTradeKey(group.executions),
    userId: group.userId,
    source: group.source,
    sourceAccountId: group.sourceAccountId,
    symbol: group.symbol,
    side,
    openedAt: openingExecution.executedAt,
    closedAt,
    tradeDate,
    tradeTime,
    quantity,
    entryPrice,
    exitPrice,
    fees,
    grossPnl,
    netPnl: grossPnl - fees,
    executionIds: group.executions.map((execution) => execution.id),
    metadata,
    warnings: buildWarnings(entryExecutions, exitExecutions),
  }

  return {
    status: 'auto_imported',
    userId: group.userId,
    source: group.source,
    draft,
    issues: [],
    links: group.executions.map((execution, index) => ({
      importExecutionId: execution.id,
      sequence: index,
    })),
  }
}