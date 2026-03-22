import type { TradeInput, TradeSide } from '../../../types/trade'

export type ImportSource = 'generic-order-history-v1'

export type ImportIssueSeverity = 'error' | 'warning' | 'info'

export type ImportRowCategory =
  | 'trade-fill'
  | 'limit-order'
  | 'stop-order'
  | 'take-profit-order'
  | 'fee'
  | 'deposit'
  | 'withdrawal'
  | 'balance-adjustment'
  | 'unsupported'

export type ImportOrderIntent = 'market' | 'limit' | 'stop' | 'take-profit' | 'unknown'

export type ImportExecutionState = 'filled' | 'partial-fill' | 'assumed-filled' | 'inactive' | 'unknown'

export type ImportTradeStatus = 'ready' | 'warning' | 'duplicate' | 'invalid' | 'open'

export type ImportConfidence = 'high' | 'medium' | 'low'

export type ImportTradeLifecycle = 'complete' | 'open'

export interface ImportIssue {
  code: string
  severity: ImportIssueSeverity
  message: string
  rowNumber?: number
  field?: string
}

export interface NormalizedImportRow {
  id: string
  rowNumber: number
  sortOrder: number
  timestamp: string | null
  symbol: string | null
  normalizedSymbol: string | null
  accountLabel: string | null
  side: 'buy' | 'sell' | null
  quantity: number | null
  price: number | null
  fee: number
  amount: number | null
  orderType: string | null
  status: string | null
  description: string | null
  category: ImportRowCategory
  orderIntent: ImportOrderIntent
  executionState: ImportExecutionState
  isFilled: boolean
  eligibleForReconstruction: boolean
  issues: ImportIssue[]
  raw: Record<string, string>
}

export interface ImportRowSummary {
  totalRows: number
  filledRows: number
  reconstructableRows: number
  ignoredRows: number
  assumedFilledRows: number
  rowsWithIssues: number
  unsupportedRows: number
  duplicateRowsInFile: number
  tradeLevelRowsConverted: number
  categories: Partial<Record<ImportRowCategory, number>>
}

export interface ImportTraceRow {
  rowNumber: number
  timestamp: string | null
  symbol: string | null
  side: 'buy' | 'sell' | null
  quantity: number | null
  price: number | null
  fee: number
  category: ImportRowCategory
  executionState: ImportExecutionState
  orderType: string | null
  status: string | null
  description: string | null
}

export interface ParsedImportFile {
  source: ImportSource
  sourceLabel: string
  supportedNote: string
  fileName: string
  rows: NormalizedImportRow[]
  fileIssues: ImportIssue[]
  summary: ImportRowSummary
}

export interface ReconstructedTradeCandidate {
  id: string
  source: ImportSource
  lifecycle: ImportTradeLifecycle
  tradeDate: string
  openedAt: string
  closedAt: string | null
  symbol: string
  accountLabel: string | null
  side: TradeSide
  entryPrice: number
  exitPrice: number | null
  quantity: number
  fees: number
  rowNumbers: number[]
  rowCount: number
  warnings: string[]
  explanations: string[]
  sourceRows: ImportTraceRow[]
  confidence: ImportConfidence
}

export interface ReconstructionSummary {
  completeTrades: number
  openTrades: number
  reconstructableRowsConsumed: number
  openRowsRetained: number
}

export interface ReconstructionResult {
  trades: ReconstructedTradeCandidate[]
  issues: ImportIssue[]
  summary: ReconstructionSummary
}

export interface ImportDuplicateMatch {
  id: string
  kind: 'exact' | 'possible'
  reason: string
  tradeDate: string
  symbol: string
  side: TradeSide
  quantity: number
}

export interface ImportPreviewTrade {
  id: string
  source: ImportSource
  lifecycle: ImportTradeLifecycle
  status: ImportTradeStatus
  selected: boolean
  confidence: ImportConfidence
  tradeDate: string
  openedAt: string
  closedAt: string | null
  symbol: string
  accountLabel: string | null
  side: TradeSide
  entryPrice: number
  exitPrice: number | null
  quantity: number
  fees: number
  grossPnl: number | null
  netPnl: number | null
  rowNumbers: number[]
  rowCount: number
  warnings: string[]
  explanations: string[]
  sourceRows: ImportTraceRow[]
  duplicateFingerprint: string
  duplicateMatch: ImportDuplicateMatch | null
  suggestedTrade: TradeInput
}