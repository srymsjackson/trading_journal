import Papa from 'papaparse'
import { normalizeInstrumentSymbol } from '../../../lib/instruments'
import {
  SUPPORTED_ORDER_HISTORY_NOTE,
  hasTimeComponent,
  parseNumericValue,
  parseTimestampValue,
  resolveColumnMap,
  validateRequiredColumns,
  validateTradeLikeRow,
} from '../validators/genericOrderHistoryValidators'
import type {
  ImportIssue,
  ImportOrderIntent,
  ImportRowCategory,
  NormalizedImportRow,
  ParsedImportFile,
} from '../types/import'

const SOURCE_LABEL = 'Generic order history CSV'

function getRowValue(row: Record<string, string>, key: string | null) {
  return key ? row[key]?.trim() ?? '' : ''
}

function detectSide(value: string) {
  const normalized = value.toLowerCase()

  if (normalized.includes('buy')) {
    return 'buy'
  }

  if (normalized.includes('sell')) {
    return 'sell'
  }

  return null
}

function detectOrderIntent(orderType: string, description: string): ImportOrderIntent {
  const combined = `${orderType} ${description}`.toLowerCase()

  if (combined.includes('take profit') || combined.includes('target')) {
    return 'take-profit'
  }

  if (combined.includes('stop')) {
    return 'stop'
  }

  if (combined.includes('limit')) {
    return 'limit'
  }

  if (combined.includes('market')) {
    return 'market'
  }

  return 'unknown'
}

function detectExecutionState(status: string, action: string, hasStatusColumn: boolean, hasTradeShape: boolean) {
  const combined = `${status} ${action}`.toLowerCase()

  if (!hasStatusColumn) {
    return hasTradeShape ? 'assumed-filled' : 'unknown'
  }

  if (combined.includes('cancel') || combined.includes('reject') || combined.includes('pending') || combined.includes('working') || combined.includes('open')) {
    return 'inactive'
  }

  if (combined.includes('partial')) {
    return 'partial-fill'
  }

  if (combined.includes('fill') || combined.includes('execute') || combined.includes('complete') || combined.includes('closed')) {
    return 'filled'
  }

  return 'unknown'
}

function classifyRow(input: {
  action: string
  orderType: string
  description: string
  side: 'buy' | 'sell' | null
  quantity: number | null
  price: number | null
  fee: number
  amount: number | null
  orderIntent: ImportOrderIntent
}) {
  const combined = `${input.action} ${input.orderType} ${input.description}`.toLowerCase()
  const looksLikeTradeRow = Boolean(
    input.side || input.quantity !== null || input.price !== null || input.orderIntent !== 'unknown',
  )

  if (combined.includes('deposit') || combined.includes('wire in') || combined.includes('cash in')) {
    return 'deposit' as const
  }

  if (combined.includes('withdraw') || combined.includes('wire out') || combined.includes('cash out')) {
    return 'withdrawal' as const
  }

  if (combined.includes('adjustment') || combined.includes('balance')) {
    return 'balance-adjustment' as const
  }

  if (!looksLikeTradeRow && (combined.includes('fee') || combined.includes('commission') || input.fee > 0)) {
    return 'fee' as const
  }

  if (input.orderIntent === 'take-profit') {
    return 'take-profit-order' as const
  }

  if (input.orderIntent === 'stop') {
    return 'stop-order' as const
  }

  if (input.orderIntent === 'limit') {
    return 'limit-order' as const
  }

  if (looksLikeTradeRow) {
    return 'trade-fill' as const
  }

  return 'unsupported' as const
}

function buildRowSignature(row: NormalizedImportRow) {
  return [
    row.timestamp ?? '',
    row.normalizedSymbol ?? row.symbol ?? '',
    row.side ?? '',
    row.quantity ?? '',
    row.price ?? '',
    row.fee,
    row.accountLabel ?? '',
    row.orderType ?? '',
    row.status ?? '',
    row.description ?? '',
  ].join('|')
}

function buildSyntheticTradeLevelRows(row: Record<string, string>, rowNumber: number, columnMap: ReturnType<typeof resolveColumnMap>) {
  const action = getRowValue(row, columnMap.action)
  const side = detectSide(action)

  if (!side || !columnMap.entryPrice || !columnMap.exitPrice) {
    return null
  }

  const entryAction = side === 'buy' ? 'Buy' : 'Sell'
  const exitAction = side === 'buy' ? 'Sell' : 'Buy'

  return [
    {
      ...row,
      __syntheticPrice: getRowValue(row, columnMap.entryPrice),
      [columnMap.action ?? 'Action']: entryAction,
      [columnMap.description ?? 'Description']: `${getRowValue(row, columnMap.description) || 'Trade row'} (entry)`,
    },
    {
      ...row,
      __syntheticPrice: getRowValue(row, columnMap.exitPrice),
      [columnMap.action ?? 'Action']: exitAction,
      [columnMap.description ?? 'Description']: `${getRowValue(row, columnMap.description) || 'Trade row'} (exit)`,
    },
  ].map((syntheticRow, index) => ({
    row: syntheticRow,
    sortOrder: rowNumber * 10 + index,
  }))
}

function normalizeCsvRow(row: Record<string, string>, rowNumber: number, sortOrder: number, columnMap: ReturnType<typeof resolveColumnMap>): NormalizedImportRow {
  const action = getRowValue(row, columnMap.action)
  const orderType = getRowValue(row, columnMap.orderType)
  const description = getRowValue(row, columnMap.description)
  const rawTimestamp = getRowValue(row, columnMap.timestamp) || null
  const timestamp = parseTimestampValue(getRowValue(row, columnMap.timestamp) || null)
  const symbol = getRowValue(row, columnMap.symbol) || null
  const normalizedSymbol = symbol ? normalizeInstrumentSymbol(symbol) : null
  const side = detectSide(action)
  const quantity = parseNumericValue(getRowValue(row, columnMap.quantity) || null)
  const price = parseNumericValue((row.__syntheticPrice ?? getRowValue(row, columnMap.price)) || null)
  const feeValue = parseNumericValue(getRowValue(row, columnMap.fee) || null)
  const fee = feeValue === null ? 0 : Math.abs(feeValue)
  const amount = parseNumericValue(getRowValue(row, columnMap.amount) || null)
  const status = getRowValue(row, columnMap.status) || null
  const accountLabel = getRowValue(row, columnMap.account) || null
  const orderIntent = detectOrderIntent(orderType, description)
  const category = classifyRow({
    action,
    orderType,
    description,
    side,
    quantity,
    price,
    fee,
    amount,
    orderIntent,
  })
  const hasTradeShape = Boolean(side && quantity !== null && price !== null)
  const executionState = detectExecutionState(status ?? '', action, Boolean(columnMap.status), hasTradeShape)
  const isFilled = executionState === 'filled' || executionState === 'partial-fill' || executionState === 'assumed-filled'
  const tradeLikeCategory: ImportRowCategory[] = ['trade-fill', 'limit-order', 'stop-order', 'take-profit-order']
  const issues: ImportIssue[] = []

  if (tradeLikeCategory.includes(category) && isFilled) {
    issues.push(...validateTradeLikeRow(rowNumber, { timestamp, normalizedSymbol, side, quantity, price }))
  }

  if (tradeLikeCategory.includes(category) && executionState === 'inactive') {
    issues.push({
      code: 'inactive_order_ignored',
      severity: 'warning',
      rowNumber,
      field: 'status',
      message: 'This order was not executed and was excluded from reconstruction.',
    })
  }

  if (tradeLikeCategory.includes(category) && executionState === 'unknown') {
    issues.push({
      code: 'unknown_execution_state',
      severity: 'warning',
      rowNumber,
      field: 'status',
      message: 'Execution status was ambiguous, so this row was not trusted for reconstruction.',
    })
  }

  if (tradeLikeCategory.includes(category) && executionState === 'assumed-filled') {
    // Aggregated into file-level messaging to avoid row-level warning spam.
  }

  if (executionState === 'partial-fill') {
    issues.push({
      code: 'partial_fill_detected',
      severity: 'warning',
      rowNumber,
      field: 'status',
      message: 'Partial fill detected; reconstruction will combine fills conservatively.',
    })
  }

  if (!timestamp) {
    issues.push({
      code: 'invalid_timestamp',
      severity: category === 'unsupported' ? 'warning' : 'error',
      rowNumber,
      field: 'timestamp',
      message: 'Timestamp could not be parsed for this row.',
    })
  }

  if (rawTimestamp && timestamp && !hasTimeComponent(rawTimestamp)) {
    issues.push({
      code: 'timestamp_missing_time',
      severity: 'warning',
      rowNumber,
      field: 'timestamp',
      message: 'Timestamp has no time component, so ordering within the day may be ambiguous.',
    })
  }

  const eligibleForReconstruction =
    tradeLikeCategory.includes(category) &&
    (executionState === 'filled' || executionState === 'partial-fill' || executionState === 'assumed-filled') &&
    !issues.some((issue) => issue.severity === 'error')

  const normalizedRow: NormalizedImportRow = {
    id: `raw-row-${rowNumber}`,
    rowNumber,
    sortOrder,
    timestamp,
    symbol,
    normalizedSymbol,
    accountLabel,
    side,
    quantity,
    price,
    fee,
    amount,
    orderType: orderType || null,
    status,
    description: description || null,
    category,
    orderIntent,
    executionState,
    isFilled,
    eligibleForReconstruction,
    issues,
    raw: row,
  }

  return normalizedRow
}

export function parseGenericOrderHistoryCsv(csvText: string, fileName: string): ParsedImportFile {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: 'greedy',
  })
  const headers = parsed.meta.fields ?? []
  const { columnMap, issues: headerIssues } = validateRequiredColumns(headers)
  const fileIssues: ImportIssue[] = [...headerIssues]

  for (const error of parsed.errors) {
    fileIssues.push({
      code: 'csv_parse_error',
      severity: 'error',
      rowNumber: error.row,
      message: error.message,
    })
  }

  const hasStatusColumn = Boolean(columnMap.status)
  const hasTradeLevelPricing = Boolean(columnMap.entryPrice && columnMap.exitPrice)
  const expandedRows = headerIssues.some((issue) => issue.severity === 'error')
    ? []
    : (parsed.data ?? []).flatMap((row: Record<string, string>, index: number) => {
        const rowNumber = index + 2

        if (hasTradeLevelPricing) {
          const syntheticRows = buildSyntheticTradeLevelRows(row, rowNumber, columnMap)
          if (syntheticRows) {
            return syntheticRows
          }
        }

        return [{ row, sortOrder: rowNumber * 10 }]
      })

  const rows = expandedRows.map(({ row, sortOrder }) =>
    normalizeCsvRow(row, Math.floor(sortOrder / 10), sortOrder, columnMap),
  )

  const seenRowSignatures = new Map<string, number>()

  for (const row of rows) {
    const signature = buildRowSignature(row)
    const firstSeenRowNumber = seenRowSignatures.get(signature)

    if (firstSeenRowNumber) {
      row.eligibleForReconstruction = false
      row.issues.push({
        code: 'duplicate_row_in_file',
        severity: 'warning',
        rowNumber: row.rowNumber,
        message: `This raw row duplicates row ${firstSeenRowNumber} in the uploaded file and was excluded from reconstruction.`,
      })
      continue
    }

    seenRowSignatures.set(signature, row.rowNumber)
  }

  const assumedFilledRows = rows.filter((row) => row.executionState === 'assumed-filled' && row.eligibleForReconstruction).length
  const tradeLevelRowsConverted = hasTradeLevelPricing ? parsed.data.length : 0

  if (!hasStatusColumn && assumedFilledRows > 0) {
    fileIssues.push({
      code: 'status_column_missing_assumed_filled',
      severity: 'info',
      message: `${assumedFilledRows} trade rows had no status column, so they were treated as filled for reconstruction.`,
    })
  }

  if (tradeLevelRowsConverted > 0) {
    fileIssues.push({
      code: 'trade_level_rows_converted',
      severity: 'info',
      message: `${tradeLevelRowsConverted} trade-level CSV rows were auto-expanded into synthetic entry and exit fills.`,
    })
  }

  const summary = rows.reduce<ParsedImportFile['summary']>(
    (result: ParsedImportFile['summary'], row: NormalizedImportRow) => {
      result.totalRows += 1
      result.categories[row.category] = (result.categories[row.category] ?? 0) + 1

      if (row.isFilled) {
        result.filledRows += 1
      }

      if (row.executionState === 'assumed-filled' && row.eligibleForReconstruction) {
        result.assumedFilledRows += 1
      }

      if (row.eligibleForReconstruction) {
        result.reconstructableRows += 1
      } else {
        result.ignoredRows += 1
      }

      if (row.issues.length > 0) {
        result.rowsWithIssues += 1
      }

      if (row.category === 'unsupported') {
        result.unsupportedRows += 1
      }

      if (row.issues.some((issue) => issue.code === 'duplicate_row_in_file')) {
        result.duplicateRowsInFile += 1
      }

      return result
    },
    {
      totalRows: 0,
      filledRows: 0,
      reconstructableRows: 0,
      ignoredRows: 0,
      rowsWithIssues: 0,
      assumedFilledRows: 0,
      unsupportedRows: 0,
      duplicateRowsInFile: 0,
      tradeLevelRowsConverted,
      categories: {},
    },
  )

  return {
    source: 'generic-order-history-v1',
    sourceLabel: SOURCE_LABEL,
    supportedNote: SUPPORTED_ORDER_HISTORY_NOTE,
    fileName,
    rows,
    fileIssues,
    summary,
  }
}