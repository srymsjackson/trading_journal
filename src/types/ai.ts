import type { TradeFilters } from './trade'

export type AiConfidence = 'low' | 'medium' | 'high'

export interface AiFinding {
  title: string
  explanation: string
  evidence: string[]
  confidence: AiConfidence
}

export interface AiScope {
  date_range: string
  trade_count: number
  filters: string[]
}

export interface AiCompanionResponse {
  summary: string
  findings: AiFinding[]
  confidence: AiConfidence
  follow_up_questions: string[]
  scope: AiScope
}

export interface AiCompanionRequest {
  question: string
  filters: TradeFilters
}
