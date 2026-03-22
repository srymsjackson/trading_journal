import { getTradeInstrument } from '../../../lib/instruments'
import type { ImportIssue } from '../types/import'

export const SUPPORTED_ORDER_HISTORY_NOTE =
  'Phase 1 supports a normalized order-history CSV with timestamp, symbol, action/side, quantity, price, and optional status, type, fee, account, amount, and description columns.'

const REQUIRED_COLUMN_GROUPS = {
  timestamp: ['timestamp', 'date/time', 'datetime', 'date', 'trade date', 'execution time'],
  symbol: ['symbol', 'instrument', 'ticker', 'product'],
  action: ['side', 'action', 'buy/sell'],
  quantity: ['quantity', 'qty', 'filled qty', 'size'],
  price: ['price', 'fill price', 'avg fill price', 'avg price'],
} as const

export const OPTIONAL_COLUMN_GROUPS = {
  fee: ['fee', 'fees', 'commission'],
  amount: ['amount', 'cash value', 'net amount'],
  orderType: ['type', 'order type', 'fill type'],
  status: ['status', 'order status'],
  account: ['account', 'account name'],
  description: ['description', 'details', 'notes', 'comment'],
  entryPrice: ['entry price', 'entry_price', 'avg entry price'],
  exitPrice: ['exit price', 'exit_price', 'avg exit price'],
} as const

export type GenericColumnKey = keyof typeof REQUIRED_COLUMN_GROUPS | keyof typeof OPTIONAL_COLUMN_GROUPS

export function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim()
}

export function buildHeaderLookup(headers: string[]) {
  const headerLookup = new Map<string, string>()

  for (const header of headers) {
    headerLookup.set(normalizeHeader(header), header)
  }

  return headerLookup
}

function resolveColumn(headerLookup: Map<string, string>, aliases: readonly string[]) {
  for (const alias of aliases) {
    const match = headerLookup.get(normalizeHeader(alias))
    if (match) {
      return match
    }
  }

  return null
}

export function resolveColumnMap(headers: string[]) {
  const headerLookup = buildHeaderLookup(headers)

  return {
    timestamp: resolveColumn(headerLookup, REQUIRED_COLUMN_GROUPS.timestamp),
    symbol: resolveColumn(headerLookup, REQUIRED_COLUMN_GROUPS.symbol),
    action: resolveColumn(headerLookup, REQUIRED_COLUMN_GROUPS.action),
    quantity: resolveColumn(headerLookup, REQUIRED_COLUMN_GROUPS.quantity),
    price: resolveColumn(headerLookup, REQUIRED_COLUMN_GROUPS.price),
    fee: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.fee),
    amount: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.amount),
    orderType: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.orderType),
    status: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.status),
    account: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.account),
    description: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.description),
    entryPrice: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.entryPrice),
    exitPrice: resolveColumn(headerLookup, OPTIONAL_COLUMN_GROUPS.exitPrice),
  }
}

export function validateRequiredColumns(headers: string[]) {
  const columnMap = resolveColumnMap(headers)
  const issues: ImportIssue[] = []
  const hasTradeLevelPricing = Boolean(columnMap.entryPrice && columnMap.exitPrice)

  for (const [key, value] of Object.entries(columnMap)) {
    if (key === 'price' && hasTradeLevelPricing) {
      continue
    }

    if (key in REQUIRED_COLUMN_GROUPS && !value) {
      issues.push({
        code: 'missing_required_column',
        severity: 'error',
        field: key,
        message: `Missing required column for ${key}.`,
      })
    }
  }

  return {
    columnMap,
    issues,
  }
}

export function parseNumericValue(value: string | null) {
  if (!value) {
    return null
  }

  const trimmed = value.trim()
  const isWrappedNegative = /^\(.*\)$/.test(trimmed)
  const normalized = trimmed
    .replace(/\$/g, '')
    .replace(/^\((.*)\)$/, '$1')

  if (normalized === '') {
    return null
  }

  const validNumericPattern = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/

  if (!validNumericPattern.test(normalized)) {
    return null
  }

  const parsed = Number(`${isWrappedNegative ? '-' : ''}${normalized.replace(/,/g, '')}`)
  return Number.isFinite(parsed) ? parsed : null
}

export function parseTimestampValue(value: string | null) {
  if (!value) {
    return null
  }

  const parsed = new Date(value)

  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return parsed.toISOString()
}

export function hasTimeComponent(value: string | null) {
  if (!value) {
    return false
  }

  return /\d{1,2}:\d{2}/.test(value)
}

export function validateTradeLikeRow(rowNumber: number, input: {
  timestamp: string | null
  normalizedSymbol: string | null
  side: 'buy' | 'sell' | null
  quantity: number | null
  price: number | null
}) {
  const issues: ImportIssue[] = []

  if (!input.timestamp) {
    issues.push({
      code: 'invalid_timestamp',
      severity: 'error',
      rowNumber,
      field: 'timestamp',
      message: 'Timestamp could not be parsed for this row.',
    })
  }

  if (!input.normalizedSymbol) {
    issues.push({
      code: 'missing_symbol',
      severity: 'error',
      rowNumber,
      field: 'symbol',
      message: 'Trade-affecting rows need a symbol.',
    })
  }

  if (!input.side) {
    issues.push({
      code: 'missing_side',
      severity: 'error',
      rowNumber,
      field: 'action',
      message: 'Trade-affecting rows need a buy or sell direction.',
    })
  }

  if (input.quantity === null || input.quantity <= 0) {
    issues.push({
      code: 'invalid_quantity',
      severity: 'error',
      rowNumber,
      field: 'quantity',
      message: 'Quantity must be greater than zero.',
    })
  }

  if (input.price === null || input.price <= 0) {
    issues.push({
      code: 'invalid_price',
      severity: 'error',
      rowNumber,
      field: 'price',
      message: 'Price must be greater than zero.',
    })
  }

  if (input.normalizedSymbol && !getTradeInstrument(input.normalizedSymbol).instrument) {
    issues.push({
      code: 'unsupported_symbol',
      severity: 'error',
      rowNumber,
      field: 'symbol',
      message: `The journal cannot calculate ${input.normalizedSymbol} yet. Add the instrument first before importing it.`,
    })
  }

  return issues
}