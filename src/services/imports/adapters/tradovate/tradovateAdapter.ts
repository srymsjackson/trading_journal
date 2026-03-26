import type { CanonicalExecution, ValidationIssue } from '../../../../types/import'
import type {
  TradovateRawExecution,
  TradovateRawFill,
  TradovateRawOrder,
  TradovateSyncResponse,
} from '../../integrations/tradovate/types'

export interface TradovateAdapterFailure {
  rowNumber: number
  values: Record<string, string>
  issues: ValidationIssue[]
}

export interface TradovateAdapterResult {
  executions: CanonicalExecution[]
  failedRows: TradovateAdapterFailure[]
  assumptions: string[]
}

function normalizeString(value: unknown) {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }

  return null
}

function normalizeUpper(value: unknown) {
  const normalized = normalizeString(value)
  return normalized ? normalized.toUpperCase() : null
}

function normalizeNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function normalizePositiveNumber(field: string, value: unknown, issues: ValidationIssue[]) {
  const normalized = normalizeNumber(value)

  if (normalized === null) {
    issues.push({
      field,
      code: 'missing_number',
      message: `${field} is required.`,
      severity: 'error',
    })
    return null
  }

  if (normalized <= 0) {
    issues.push({
      field,
      code: 'non_positive_number',
      message: `${field} must be greater than zero.`,
      severity: 'error',
    })
    return null
  }

  return normalized
}

function normalizeTimestamp(value: unknown) {
  const normalized = normalizeString(value)

  if (!normalized) {
    return null
  }

  const parsed = new Date(normalized)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function normalizeSide(value: unknown, issues: ValidationIssue[]) {
  const normalized = normalizeString(value)?.toLowerCase()

  if (normalized === 'buy' || normalized === 'long') {
    return 'buy' as const
  }

  if (normalized === 'sell' || normalized === 'short') {
    return 'sell' as const
  }

  issues.push({
    field: 'side',
    code: 'invalid_side',
    message: 'side must be buy or sell.',
    severity: 'error',
  })
  return null
}

function toFailureValues(fill: TradovateRawFill) {
  return Object.fromEntries(
    Object.entries(fill).map(([key, value]) => [key, value == null ? '' : String(value)]),
  )
}

function toFillLikeExecution(execution: TradovateRawExecution): TradovateRawFill {
  return {
    id: execution.id,
    execId: execution.execId ?? execution.executionId,
    executionId: execution.executionId ?? execution.execId,
    orderId: execution.orderId,
    positionId: execution.positionId,
    accountId: execution.accountId,
    symbol: execution.symbol,
    contractName: execution.contractName,
    side: execution.side,
    buySell: execution.buySell,
    action: execution.action,
    qty: execution.qty ?? execution.quantity,
    quantity: execution.quantity ?? execution.qty,
    price: execution.price,
    fee: execution.fee ?? execution.commission,
    commission: execution.commission ?? execution.fee,
    currency: execution.currency,
    timestamp: execution.timestamp,
    createdAt: execution.createdAt,
    rawExecution: execution,
  }
}

function buildOrderById(orders: TradovateRawOrder[]) {
  return new Map(
    orders.flatMap((order) => {
      const id = normalizeString(order.orderId ?? order.id)
      return id ? [[id, order] as const] : []
    }),
  )
}

function buildExecutionById(executions: TradovateRawExecution[]) {
  return new Map(
    executions.flatMap((execution) => {
      const id = normalizeString(execution.execId ?? execution.executionId ?? execution.id)
      return id ? [[id, execution] as const] : []
    }),
  )
}

function resolveExecutionTimestamp(fill: TradovateRawFill, execution: TradovateRawExecution | null, order: TradovateRawOrder | null) {
  return (
    normalizeTimestamp(fill.timestamp) ??
    normalizeTimestamp(fill.fillTime) ??
    normalizeTimestamp(fill.createdAt) ??
    normalizeTimestamp(execution?.timestamp) ??
    normalizeTimestamp(execution?.createdAt) ??
    normalizeTimestamp(order?.timestamp) ??
    normalizeTimestamp(order?.createdAt)
  )
}

export function adaptTradovateSnapshot(snapshot: TradovateSyncResponse): TradovateAdapterResult {
  const executions: CanonicalExecution[] = []
  const failedRows: TradovateAdapterFailure[] = []
  const assumptions = [...snapshot.assumptions]
  const ordersById = buildOrderById(snapshot.orders)
  const executionsById = buildExecutionById(snapshot.executions)
  const fillStream = snapshot.fills.length > 0 ? snapshot.fills : snapshot.executions.map((execution) => toFillLikeExecution(execution))

  if (snapshot.fills.length === 0) {
    assumptions.push('Tradovate fills were not returned. The adapter fell back to execution records as fill-like events so the shared pipeline can still run against environments that expose executions differently.')
  }

  fillStream.forEach((fill, index) => {
    const issues: ValidationIssue[] = []
    const sourceExecutionId = normalizeString(fill.execId ?? fill.executionId ?? fill.id)
    const sourceOrderId = normalizeString(fill.orderId)
    const execution = sourceExecutionId ? executionsById.get(sourceExecutionId) ?? null : null
    const order = sourceOrderId ? ordersById.get(sourceOrderId) ?? null : null
    const sourceAccountId =
      normalizeString(fill.accountId) ??
      normalizeString(execution?.accountId) ??
      normalizeString(order?.accountId)
    const symbol =
      normalizeUpper(fill.symbol) ??
      normalizeUpper(fill.contractName) ??
      normalizeUpper(execution?.symbol) ??
      normalizeUpper(execution?.contractName) ??
      normalizeUpper(order?.symbol) ??
      normalizeUpper(order?.contractName)
    const side = normalizeSide(fill.side ?? fill.buySell ?? fill.action ?? execution?.side ?? execution?.buySell ?? execution?.action ?? order?.action ?? order?.side, issues)
    const quantity = normalizePositiveNumber('quantity', fill.qty ?? fill.quantity ?? execution?.qty ?? execution?.quantity, issues)
    const price = normalizePositiveNumber('price', fill.price ?? fill.fillPrice ?? execution?.price, issues)
    const fee = normalizeNumber(fill.fee ?? fill.commission ?? execution?.fee ?? execution?.commission) ?? 0
    const executedAt = resolveExecutionTimestamp(fill, execution, order)
    const sourcePositionId = normalizeString(fill.positionId ?? execution?.positionId ?? order?.positionId)
    const currency = normalizeString(fill.currency ?? execution?.currency)

    if (!sourceExecutionId) {
      issues.push({
        field: 'sourceExecutionId',
        code: 'missing_source_execution_id',
        message: 'Tradovate fill is missing a stable execution identifier.',
        severity: 'error',
      })
    }

    if (!sourceAccountId) {
      issues.push({
        field: 'sourceAccountId',
        code: 'missing_source_account_id',
        message: 'Tradovate fill is missing an account identifier.',
        severity: 'error',
      })
    }

    if (!symbol) {
      issues.push({
        field: 'symbol',
        code: 'missing_symbol',
        message: 'Tradovate fill is missing a symbol.',
        severity: 'error',
      })
    }

    if (!executedAt) {
      issues.push({
        field: 'executedAt',
        code: 'missing_executed_at',
        message: 'Tradovate fill is missing an execution timestamp.',
        severity: 'error',
      })
    }

    if (!sourceExecutionId || !sourceAccountId || !symbol || !side || quantity === null || price === null || !executedAt) {
      failedRows.push({
        rowNumber: index + 1,
        values: toFailureValues(fill),
        issues,
      })
      return
    }

    executions.push({
      source: 'tradovate',
      sourceAccountId,
      sourceExecutionId,
      sourceOrderId,
      sourcePositionId,
      symbol,
      side,
      quantity,
      price,
      fee,
      executedAt,
      currency,
      metadata: {
        orderStatus: normalizeString(order?.status),
        orderType: normalizeString(order?.orderType),
      },
      raw: {
        fill,
        execution,
        order,
      },
    })
  })

  return {
    executions,
    failedRows,
    assumptions,
  }
}