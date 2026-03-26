import type { ImportCheckpointState, ImportRunMode } from '../../../../types/import'

export interface TradovateSyncRequest {
  connectionId: string
  mode: Extract<ImportRunMode, 'manual' | 'scheduled' | 'backfill'>
  fromTimestamp?: string | null
  toTimestamp?: string | null
  limit?: number
  accountIds?: string[]
  useMockData?: boolean
}

export interface TradovateRawFill {
  id?: string | number
  execId?: string | number
  executionId?: string | number
  orderId?: string | number
  positionId?: string | number
  accountId?: string | number
  symbol?: string
  contractName?: string
  side?: string
  buySell?: string
  action?: string
  qty?: string | number
  quantity?: string | number
  price?: string | number
  fillPrice?: string | number
  fee?: string | number
  commission?: string | number
  currency?: string
  timestamp?: string
  fillTime?: string
  createdAt?: string
  [key: string]: unknown
}

export interface TradovateRawOrder {
  id?: string | number
  orderId?: string | number
  accountId?: string | number
  symbol?: string
  contractName?: string
  action?: string
  side?: string
  positionId?: string | number
  timestamp?: string
  createdAt?: string
  status?: string
  orderType?: string
  [key: string]: unknown
}

export interface TradovateRawExecution {
  id?: string | number
  execId?: string | number
  executionId?: string | number
  orderId?: string | number
  positionId?: string | number
  accountId?: string | number
  symbol?: string
  contractName?: string
  side?: string
  buySell?: string
  action?: string
  qty?: string | number
  quantity?: string | number
  price?: string | number
  fee?: string | number
  commission?: string | number
  timestamp?: string
  createdAt?: string
  currency?: string
  [key: string]: unknown
}

export interface TradovateSyncResponse {
  source: 'tradovate'
  checkpoint: ImportCheckpointState | null
  polledAccountIds: string[]
  fills: TradovateRawFill[]
  orders: TradovateRawOrder[]
  executions: TradovateRawExecution[]
  assumptions: string[]
}