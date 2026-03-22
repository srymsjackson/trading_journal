import type { ImportIssue, ImportRowCategory, ImportTraceRow, NormalizedImportRow, ReconstructionResult, ReconstructedTradeCandidate } from '../types/import'

type OpenPosition = {
  symbol: string
  accountLabel: string | null
  side: 'long' | 'short'
  openedAt: string
  entryQuantity: number
  remainingQuantity: number
  entryNotional: number
  exitQuantity: number
  exitNotional: number
  fees: number
  rowNumbers: number[]
  warnings: string[]
  explanations: string[]
  sourceRows: ImportTraceRow[]
}

function groupKey(row: NormalizedImportRow) {
  return [row.accountLabel ?? '', row.normalizedSymbol ?? ''].join('|')
}

function addWarning(openPosition: OpenPosition, message: string) {
  if (!openPosition.warnings.includes(message)) {
    openPosition.warnings.push(message)
  }
}

function addExplanation(openPosition: OpenPosition, message: string) {
  openPosition.explanations.push(message)
}

function toTraceRow(row: NormalizedImportRow): ImportTraceRow {
  return {
    rowNumber: row.rowNumber,
    timestamp: row.timestamp,
    symbol: row.symbol,
    side: row.side,
    quantity: row.quantity,
    price: row.price,
    fee: row.fee,
    category: row.category,
    executionState: row.executionState,
    orderType: row.orderType,
    status: row.status,
    description: row.description,
  }
}

function getConfidence(warnings: string[]): ReconstructedTradeCandidate['confidence'] {
  if (warnings.length === 0) {
    return 'high'
  }

  if (warnings.some((warning) => warning.includes('reversal') || warning.includes('carried') || warning.includes('missing time'))) {
    return 'low'
  }

  if (warnings.some((warning) => warning.includes('scale') || warning.includes('Partial fill'))) {
    return 'medium'
  }

  return 'medium'
}

function buildCandidate(openPosition: OpenPosition, lifecycle: ReconstructedTradeCandidate['lifecycle'], closedAt: string | null): ReconstructedTradeCandidate {
  return {
    id: `candidate-${openPosition.symbol}-${openPosition.openedAt}-${closedAt}`,
    source: 'generic-order-history-v1',
    lifecycle,
    tradeDate: openPosition.openedAt.slice(0, 10),
    openedAt: openPosition.openedAt,
    closedAt,
    symbol: openPosition.symbol,
    accountLabel: openPosition.accountLabel,
    side: openPosition.side,
    entryPrice: openPosition.entryNotional / openPosition.entryQuantity,
    exitPrice: lifecycle === 'complete' ? openPosition.exitNotional / openPosition.exitQuantity : null,
    quantity: lifecycle === 'complete' ? openPosition.exitQuantity : openPosition.remainingQuantity,
    fees: openPosition.fees,
    rowNumbers: [...openPosition.rowNumbers],
    rowCount: openPosition.rowNumbers.length,
    warnings: [...openPosition.warnings],
    explanations: [...openPosition.explanations],
    sourceRows: [...openPosition.sourceRows],
    confidence: getConfidence(openPosition.warnings),
  }
}

function createOpenPosition(row: NormalizedImportRow, carryOverFee = 0) {
  const quantity = row.quantity ?? 0
  const price = row.price ?? 0

  return {
    symbol: row.normalizedSymbol ?? '',
    accountLabel: row.accountLabel,
    side: row.side === 'buy' ? 'long' : 'short',
    openedAt: row.timestamp ?? '',
    entryQuantity: quantity,
    remainingQuantity: quantity,
    entryNotional: price * quantity,
    exitQuantity: 0,
    exitNotional: 0,
    fees: row.fee + carryOverFee,
    rowNumbers: [row.rowNumber],
    warnings: carryOverFee > 0 ? ['Standalone fees were carried into the next trade.'] : [],
    explanations: [
      `${row.side === 'buy' ? 'Opened long' : 'Opened short'} position from row ${row.rowNumber} at ${row.price ?? 'N/A'} for ${row.quantity ?? 'N/A'} units.`,
    ],
    sourceRows: [toTraceRow(row)],
  } satisfies OpenPosition
}

function allocateExit(openPosition: OpenPosition, row: NormalizedImportRow, closingQuantity: number, feeShare: number) {
  const price = row.price ?? 0

  openPosition.remainingQuantity -= closingQuantity
  openPosition.exitQuantity += closingQuantity
  openPosition.exitNotional += price * closingQuantity
  openPosition.fees += feeShare
  openPosition.rowNumbers.push(row.rowNumber)
  openPosition.sourceRows.push(toTraceRow(row))
}

export function reconstructTrades(rows: NormalizedImportRow[]): ReconstructionResult {
  const eligibleCategories: ImportRowCategory[] = ['trade-fill', 'limit-order', 'stop-order', 'take-profit-order']
  const groupedRows = new Map<string, NormalizedImportRow[]>()
  const groupedFees = new Map<string, number>()
  const trades: ReconstructedTradeCandidate[] = []
  const issues: ImportIssue[] = []
  let reconstructableRowsConsumed = 0
  let openRowsRetained = 0

  for (const row of rows) {
    const key = groupKey(row)

    if (row.category === 'fee' && row.timestamp && row.normalizedSymbol) {
      groupedFees.set(key, (groupedFees.get(key) ?? 0) + row.fee)
      continue
    }

    if (row.category === 'fee' && row.fee > 0) {
      issues.push({
        code: 'unmapped_fee_row',
        severity: 'warning',
        rowNumber: row.rowNumber,
        message: 'A fee row could not be mapped to a symbol and was excluded from reconstruction.',
      })
    }

    if (!row.eligibleForReconstruction || !eligibleCategories.includes(row.category)) {
      continue
    }

    const current = groupedRows.get(key) ?? []
    current.push(row)
    groupedRows.set(key, current)
  }

  for (const [key, symbolRows] of groupedRows.entries()) {
    const orderedRows = [...symbolRows].sort((left, right) => {
      const timestampComparison = (left.timestamp ?? '').localeCompare(right.timestamp ?? '')
      if (timestampComparison !== 0) {
        return timestampComparison
      }

      return left.sortOrder - right.sortOrder
    })
    let openPosition: OpenPosition | null = null
    let pendingFees = groupedFees.get(key) ?? 0

    for (const row of orderedRows) {
      const quantity = row.quantity ?? 0
      const direction = row.side === 'buy' ? 1 : -1

      if (!openPosition) {
        openPosition = createOpenPosition(row, pendingFees)
        reconstructableRowsConsumed += 1
        pendingFees = 0

        if (row.issues.some((issue) => issue.code === 'timestamp_missing_time')) {
          addWarning(openPosition, 'At least one source row is missing time-of-day precision.')
        }

        if (row.executionState === 'partial-fill') {
          addWarning(openPosition, 'Partial fill rows were combined during reconstruction.')
        }

        continue
      }

      const openDirection = openPosition.side === 'long' ? 1 : -1

      if (direction === openDirection) {
        openPosition.entryQuantity += quantity
        openPosition.remainingQuantity += quantity
        openPosition.entryNotional += (row.price ?? 0) * quantity
        openPosition.fees += row.fee
        openPosition.rowNumbers.push(row.rowNumber)
        openPosition.sourceRows.push(toTraceRow(row))
        addWarning(openPosition, 'Position scaled in across multiple fills.')
        addExplanation(openPosition, `Scaled into the position with row ${row.rowNumber} at ${row.price ?? 'N/A'} for ${quantity}.`)

        if (row.executionState === 'partial-fill') {
          addWarning(openPosition, 'Partial fill rows were combined during reconstruction.')
        }

        reconstructableRowsConsumed += 1

        continue
      }

      const closingQuantity = Math.min(openPosition.remainingQuantity, quantity)
      const feeShare = quantity > 0 ? row.fee * (closingQuantity / quantity) : 0
      allocateExit(openPosition, row, closingQuantity, feeShare)
      reconstructableRowsConsumed += 1
      addExplanation(openPosition, `Closed ${closingQuantity} units with row ${row.rowNumber} at ${row.price ?? 'N/A'}.`)

      if (openPosition.remainingQuantity === 0) {
        trades.push(buildCandidate(openPosition, 'complete', row.timestamp ?? openPosition.openedAt))
      } else {
        addWarning(openPosition, 'Position scaled out across multiple fills.')
      }

      const leftoverQuantity = quantity - closingQuantity

      if (openPosition.remainingQuantity === 0) {
        if (leftoverQuantity > 0) {
          openPosition = createOpenPosition(
            {
              ...row,
              quantity: leftoverQuantity,
              fee: row.fee - feeShare,
            },
            0,
          )
          reconstructableRowsConsumed += 1
          addWarning(openPosition, 'Position reversal was split into a new trade.')
          addExplanation(openPosition, `Row ${row.rowNumber} reversed direction; leftover quantity started a new trade.`)
        } else {
          openPosition = null
        }

        continue
      }

      if (leftoverQuantity > 0) {
        trades.push(buildCandidate(openPosition, 'complete', row.timestamp ?? openPosition.openedAt))
        openPosition = createOpenPosition(
          {
            ...row,
            quantity: leftoverQuantity,
            fee: row.fee - feeShare,
          },
          0,
        )
        reconstructableRowsConsumed += 1
        addWarning(openPosition, 'Position reversal was split into a new trade.')
        addExplanation(openPosition, `Row ${row.rowNumber} reversed direction; leftover quantity started a new trade.`)
      }
    }

    if (openPosition) {
      addWarning(openPosition, 'Position is still open because no closing fill was found yet.')
      addExplanation(openPosition, 'This candidate was retained as an open trade instead of being discarded, so you can review the partial position state.')
      openRowsRetained += openPosition.rowNumbers.length
      trades.push(buildCandidate(openPosition, 'open', null))
      issues.push({
        code: 'open_position_remaining',
        severity: 'info',
        rowNumber: openPosition.rowNumbers[openPosition.rowNumbers.length - 1],
        message: `Rows for ${openPosition.symbol} ended with an open position. The candidate was kept as OPEN and excluded from PnL until a closing fill exists.`,
      })
    }
  }

  const completeTrades = trades.filter((trade) => trade.lifecycle === 'complete').length
  const openTrades = trades.filter((trade) => trade.lifecycle === 'open').length

  issues.unshift({
    code: 'reconstruction_complete_summary',
    severity: 'info',
    message: `${completeTrades} complete trades reconstructed.`,
  })

  if (openTrades > 0) {
    issues.unshift({
      code: 'reconstruction_open_summary',
      severity: 'warning',
      message: `${openTrades} incomplete trades detected and retained as OPEN candidates.`,
    })
  }

  return {
    trades,
    issues,
    summary: {
      completeTrades,
      openTrades,
      reconstructableRowsConsumed,
      openRowsRetained,
    },
  }
}