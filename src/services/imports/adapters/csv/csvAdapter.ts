import type { CanonicalExecution, ValidationIssue } from '../../../../types/import'
import { parseCsvText } from './csvParser'

interface CsvAdapterOptions {
  fileName: string
}

export interface CsvAdapterFailure {
  rowNumber: number
  values: Record<string, string>
  issues: ValidationIssue[]
}

export interface CsvAdapterResult {
  executions: CanonicalExecution[]
  failedRows: CsvAdapterFailure[]
}

const headerAliases = {
  sourceExecutionId: ['source_execution_id', 'execution_id', 'fill_id', 'id'],
  sourceOrderId: ['source_order_id', 'order_id'],
  sourcePositionId: ['source_position_id', 'position_id'],
  sourceAccountId: ['source_account_id', 'account_id', 'account', 'account_label', 'account_name'],
  executedAt: ['executed_at', 'execution_time', 'timestamp', 'datetime'],
  tradeDate: ['trade_date', 'date'],
  tradeTime: ['trade_time', 'time'],
  symbol: ['symbol', 'ticker'],
  side: ['side', 'direction'],
  price: ['price', 'fill_price', 'execution_price'],
  quantity: ['quantity', 'qty', 'size'],
  fee: ['fee', 'fees', 'commission'],
  currency: ['currency'],
} as const

function normalizeHeader(header: string) {
  return header.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')
}

function getValue(values: Record<string, string>, aliases: readonly string[]) {
  const normalizedEntries = Object.entries(values).map(([key, value]) => [normalizeHeader(key), value] as const)

  for (const alias of aliases) {
    const normalizedAlias = normalizeHeader(alias)
    const match = normalizedEntries.find(([key]) => key === normalizedAlias)

    if (match && match[1].trim().length > 0) {
      return match[1].trim()
    }
  }

  return null
}

function parseNumber(field: string, rawValue: string | null, issues: ValidationIssue[]) {
  if (!rawValue) {
    issues.push({
      field,
      code: 'missing_number',
      message: `${field} is required.`,
      severity: 'error',
    })
    return null
  }

  const parsed = Number(rawValue)
  if (!Number.isFinite(parsed)) {
    issues.push({
      field,
      code: 'invalid_number',
      message: `${field} must be a valid number.`,
      severity: 'error',
    })
    return null
  }

  return parsed
}

function parsePositiveNumber(field: string, rawValue: string | null, issues: ValidationIssue[]) {
  const parsed = parseNumber(field, rawValue, issues)
  if (parsed === null) {
    return null
  }

  if (parsed <= 0) {
    issues.push({
      field,
      code: 'non_positive_number',
      message: `${field} must be greater than zero.`,
      severity: 'error',
    })
    return null
  }

  return parsed
}

function parseFee(rawValue: string | null, issues: ValidationIssue[]) {
  if (!rawValue) {
    return {
      value: 0,
      missing: true,
    }
  }

  const parsed = Number(rawValue)
  if (!Number.isFinite(parsed) || parsed < 0) {
    issues.push({
      field: 'fee',
      code: 'invalid_fee',
      message: 'fee must be zero or greater.',
      severity: 'error',
    })
    return null
  }

  return {
    value: parsed,
    missing: false,
  }
}

function parseTradeSide(rawValue: string | null, issues: ValidationIssue[]) {
  const normalized = rawValue?.trim().toLowerCase()

  if (normalized === 'long' || normalized === 'buy') {
    return 'buy' as const
  }

  if (normalized === 'short' || normalized === 'sell') {
    return 'sell' as const
  }

  issues.push({
    field: 'side',
    code: 'invalid_side',
    message: 'side must be long or short.',
    severity: 'error',
  })
  return null
}

function normalizeTime(rawValue: string | null) {
  if (!rawValue) {
    return null
  }

  const trimmed = rawValue.trim()
  const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/)
  if (!match) {
    return null
  }

  const hours = match[1].padStart(2, '0')
  const minutes = match[2]
  const seconds = match[3] ?? '00'

  return `${hours}:${minutes}:${seconds}`
}

function normalizeDate(rawValue: string | null) {
  if (!rawValue) {
    return null
  }

  const trimmed = rawValue.trim()
  const direct = trimmed.match(/^\d{4}-\d{2}-\d{2}$/)
  if (direct) {
    return trimmed
  }

  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!slash) {
    return null
  }

  const month = slash[1].padStart(2, '0')
  const day = slash[2].padStart(2, '0')

  return `${slash[3]}-${month}-${day}`
}

function normalizeTimestamp(rawValue: string | null) {
  if (!rawValue) {
    return null
  }

  const parsed = new Date(rawValue)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return parsed.toISOString()
}

function buildExecutedAt(values: Record<string, string>) {
  const directTimestamp = normalizeTimestamp(getValue(values, headerAliases.executedAt))

  if (directTimestamp) {
    return directTimestamp
  }

  const tradeDate = normalizeDate(getValue(values, headerAliases.tradeDate))
  const tradeTime = normalizeTime(getValue(values, headerAliases.tradeTime))

  if (!tradeDate) {
    return null
  }

  const parsed = new Date(`${tradeDate}T${tradeTime ?? '12:00:00'}Z`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

export function adaptCsvFile(text: string, options: CsvAdapterOptions): CsvAdapterResult {
  const rows = parseCsvText(text)
  const executions: CanonicalExecution[] = []
  const failedRows: CsvAdapterFailure[] = []

  for (const row of rows) {
    const issues: ValidationIssue[] = []
    const sourceExecutionId = getValue(row.values, headerAliases.sourceExecutionId)
    const sourceOrderId = getValue(row.values, headerAliases.sourceOrderId)
    const sourcePositionId = getValue(row.values, headerAliases.sourcePositionId)
    const sourceAccountId = getValue(row.values, headerAliases.sourceAccountId) ?? 'csv-upload'
    const tradeSide = parseTradeSide(getValue(row.values, headerAliases.side), issues)
    const symbol = (getValue(row.values, headerAliases.symbol) ?? '').trim().toUpperCase()
    const quantity = parsePositiveNumber('quantity', getValue(row.values, headerAliases.quantity), issues)
    const price = parsePositiveNumber('price', getValue(row.values, headerAliases.price), issues)
    const fee = parseFee(getValue(row.values, headerAliases.fee), issues)
    const executedAt = buildExecutedAt(row.values)

    if (!sourceExecutionId) {
      issues.push({
        field: 'source_execution_id',
        code: 'missing_source_execution_id',
        message: 'source_execution_id is required for idempotent imports.',
        severity: 'error',
      })
    }

    if (!symbol) {
      issues.push({
        field: 'symbol',
        code: 'missing_symbol',
        message: 'symbol is required.',
        severity: 'error',
      })
    }

    if (!executedAt) {
      issues.push({
        field: 'executed_at',
        code: 'missing_executed_at',
        message: 'executed_at or a valid date/time combination is required.',
        severity: 'error',
      })
    }

    if (!sourceExecutionId || !executedAt || !tradeSide || !symbol || quantity === null || price === null || fee === null) {
      failedRows.push({
        rowNumber: row.rowNumber,
        values: row.values,
        issues,
      })
      continue
    }

    const currency = getValue(row.values, headerAliases.currency)
    const metadata = {
      fileName: options.fileName,
      rowNumber: row.rowNumber,
      fee_missing: fee.missing,
    }

    executions.push({
      source: 'csv',
      sourceAccountId,
      sourceExecutionId,
      sourceOrderId,
      sourcePositionId,
      symbol,
      side: tradeSide,
      quantity,
      price,
      fee: fee.value,
      executedAt,
      currency,
      metadata,
      raw: row.values,
    })
  }

  return {
    executions,
    failedRows,
  }
}