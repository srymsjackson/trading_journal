import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  buildDashboardSummary,
  buildInsights,
  describeTradeFilters,
  filterTrades,
} from '../_shared/analytics.ts'
import type { AiCompanionResponse, AiConfidence, TradeFilters, TradeRecord } from '../_shared/types.ts'
import { corsHeaders } from '../_shared/cors.ts'

const fullTradeSelect = [
  'id',
  'user_id',
  'trade_date',
  'trade_time',
  'symbol',
  'side',
  'entry_price',
  'exit_price',
  'quantity',
  'stop_loss',
  'take_profit',
  'fees',
  'timeframe',
  'setup_type',
  'confidence_rating',
  'mistake_flag',
  'mistake_type',
  'mistake_tags',
  'followed_plan',
  'trade_notes',
  'mistake_notes',
  'gross_pnl',
  'net_pnl',
  'risk_amount',
  'r_multiple',
  'risk_reward_ratio',
  'result',
  'tags',
  'screenshot_url',
  'screenshot_urls',
  'account_label',
  'market_condition',
  'created_at',
  'updated_at',
].join(',')

const legacyTradeSelect = [
  'id',
  'user_id',
  'trade_date',
  'symbol',
  'side',
  'entry_price',
  'exit_price',
  'quantity',
  'stop_loss',
  'take_profit',
  'fees',
  'timeframe',
  'setup_type',
  'confidence_rating',
  'mistake_flag',
  'mistake_type',
  'followed_plan',
  'trade_notes',
  'mistake_notes',
  'gross_pnl',
  'net_pnl',
  'risk_reward_ratio',
  'result',
  'tags',
  'screenshot_urls',
  'account_label',
  'market_condition',
  'created_at',
  'updated_at',
].join(',')

const disallowedQuestionPattern = /(short this now|long this now|entry signal|exit signal|market direction|what trade should i take|where should i put my stop|predict)/i

function buildScope(filters: TradeFilters, tradeCount: number) {
  const scope = describeTradeFilters(filters)

  return {
    date_range: scope.label,
    trade_count: tradeCount,
    filters: scope.filters,
  }
}

function truncate(value: string | null, limit: number) {
  if (!value) {
    return null
  }

  return value.length <= limit ? value : `${value.slice(0, limit)}...`
}

function compactBreakdown(rows: Array<{ name: string; trades: number; winRate: number; averagePnl: number; netPnl: number }>, limit = 6) {
  return rows.slice(0, limit).map((row) => ({
    name: row.name,
    trades: row.trades,
    win_rate: row.winRate,
    average_pnl: row.averagePnl,
    net_pnl: row.netPnl,
  }))
}

function isMissingColumnError(error: unknown) {
  if (!error || typeof error !== 'object') {
    return false
  }

  const message = 'message' in error && typeof error.message === 'string' ? error.message : ''
  const details = 'details' in error && typeof error.details === 'string' ? error.details : ''
  const hint = 'hint' in error && typeof error.hint === 'string' ? error.hint : ''
  const combined = `${message} ${details} ${hint}`.toLowerCase()

  return (
    combined.includes('schema cache') ||
    combined.includes("could not find the '") ||
    combined.includes('column')
  )
}

function toStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return []
  }

  return value.map((item) => String(item)).filter(Boolean)
}

function toNullableNumber(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  if (typeof value === 'number') {
    return value
  }

  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isNaN(parsed) ? null : parsed
  }

  return null
}

function normalizeTradeRows(rows: Record<string, unknown>[]) {
  return rows.map((row) => {
    const screenshotUrls = toStringArray(row.screenshot_urls)
    const screenshotUrl =
      (typeof row.screenshot_url === 'string' && row.screenshot_url) || screenshotUrls[0] || null
    const mistakeType = (row.mistake_type as string | null) ?? null
    const mistakeTags = toStringArray(row.mistake_tags)

    return {
      id: String(row.id),
      user_id: String(row.user_id),
      trade_date: String(row.trade_date),
      trade_time: typeof row.trade_time === 'string' ? row.trade_time.slice(0, 5) : null,
      symbol: String(row.symbol),
      side: row.side as TradeRecord['side'],
      entry_price: Number(row.entry_price ?? 0),
      exit_price: Number(row.exit_price ?? 0),
      quantity: Number(row.quantity ?? 0),
      stop_loss: toNullableNumber(row.stop_loss),
      take_profit: toNullableNumber(row.take_profit),
      fees: Number(row.fees ?? 0),
      timeframe: String(row.timeframe),
      setup_type: String(row.setup_type),
      confidence_rating: Number(row.confidence_rating ?? 0),
      mistake_flag: Boolean(row.mistake_flag),
      mistake_type: mistakeType,
      mistake_tags: mistakeTags.length > 0 ? mistakeTags : mistakeType ? [mistakeType] : [],
      followed_plan: Boolean(row.followed_plan),
      trade_notes: (row.trade_notes as string | null) ?? null,
      mistake_notes: (row.mistake_notes as string | null) ?? null,
      gross_pnl: Number(row.gross_pnl ?? 0),
      net_pnl: Number(row.net_pnl ?? 0),
      risk_amount: toNullableNumber(row.risk_amount),
      r_multiple: toNullableNumber(row.r_multiple),
      risk_reward_ratio: toNullableNumber(row.risk_reward_ratio),
      result: row.result as TradeRecord['result'],
      tags: toStringArray(row.tags),
      screenshot_url: screenshotUrl,
      screenshot_urls: screenshotUrl ? [screenshotUrl] : screenshotUrls,
      account_label: (row.account_label as string | null) ?? null,
      market_condition: (row.market_condition as string | null) ?? null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    } satisfies TradeRecord
  })
}

function buildTradesQuery(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  filters: TradeFilters,
  useLegacySchema = false,
) {
  let query = supabase
    .from('trades')
    .select(useLegacySchema ? legacyTradeSelect : fullTradeSelect)
    .eq('user_id', userId)

  if (filters.symbol) {
    query = query.eq('symbol', filters.symbol.toUpperCase())
  }
  if (filters.setupType) {
    query = query.eq('setup_type', filters.setupType)
  }
  if (filters.timeframe) {
    query = query.eq('timeframe', filters.timeframe)
  }
  if (filters.side !== 'all') {
    query = query.eq('side', filters.side)
  }
  if (filters.result !== 'all') {
    query = query.eq('result', filters.result)
  }
  if (filters.mistakeMode === 'mistake') {
    query = query.eq('mistake_flag', true)
  }
  if (filters.mistakeMode === 'clean') {
    query = query.eq('mistake_flag', false)
  }
  if (filters.followedPlan === 'followed') {
    query = query.eq('followed_plan', true)
  }
  if (filters.followedPlan === 'broken') {
    query = query.eq('followed_plan', false)
  }
  if (filters.marketCondition) {
    query = query.eq('market_condition', filters.marketCondition)
  }
  if (filters.tag) {
    query = query.contains('tags', [filters.tag])
  }
  if (filters.mistakeTag && !useLegacySchema) {
    query = query.contains('mistake_tags', [filters.mistakeTag])
  }
  if (filters.startDate) {
    query = query.gte('trade_date', filters.startDate)
  }
  if (filters.endDate) {
    query = query.lte('trade_date', filters.endDate)
  }

  query = query.order('trade_date', { ascending: false })

  if (!useLegacySchema) {
    query = query.order('trade_time', { ascending: false })
  }

  return query
}

async function loadTrades(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  filters: TradeFilters,
) {
  let { data, error } = await buildTradesQuery(supabase, userId, filters, false)

  if (error && isMissingColumnError(error)) {
    const legacyResult = await buildTradesQuery(supabase, userId, filters, true)
    data = legacyResult.data
    error = legacyResult.error
  }

  if (error) {
    throw error
  }

  return normalizeTradeRows((data ?? []) as Record<string, unknown>[])
}

function refusalResponse(scope: ReturnType<typeof buildScope>): AiCompanionResponse {
  return {
    summary: 'I can review your journal data, but I cannot provide live trade advice, entry or exit signals, or market predictions.',
    findings: [
      {
        title: 'Ask about journal evidence instead',
        explanation: 'Keep questions focused on your recorded trades, setups, mistakes, filters, and performance patterns.',
        evidence: [`Current scope: ${scope.date_range}`, `Trades in scope: ${scope.trade_count}`],
        confidence: 'high',
      },
    ],
    confidence: 'high',
    follow_up_questions: [
      'What are my biggest mistakes lately?',
      'What setups perform best in this scope?',
      'Compare mornings vs afternoons',
    ],
    scope,
  }
}

function lowDataResponse(scope: ReturnType<typeof buildScope>): AiCompanionResponse {
  return {
    summary: 'There is not enough data in the current scope for a useful AI review yet.',
    findings: [
      {
        title: 'Insufficient sample size',
        explanation: 'The journal companion is constrained to the current filtered scope and avoids making strong claims on very small samples.',
        evidence: [`Trades in scope: ${scope.trade_count}`],
        confidence: 'high',
      },
    ],
    confidence: 'high',
    follow_up_questions: ['Expand the date range', 'Review my recent performance', 'What does my dashboard say in this scope?'],
    scope,
  }
}

function normalizeConfidence(value: unknown): AiConfidence {
  return value === 'high' || value === 'medium' || value === 'low' ? value : 'medium'
}

function normalizeResponse(data: unknown, scope: ReturnType<typeof buildScope>): AiCompanionResponse {
  const parsed = typeof data === 'object' && data ? (data as Record<string, unknown>) : {}
  const findings = Array.isArray(parsed.findings)
    ? parsed.findings
        .map((item) => {
          if (!item || typeof item !== 'object') {
            return null
          }

          const finding = item as Record<string, unknown>
          return {
            title: typeof finding.title === 'string' ? finding.title : 'Finding',
            explanation:
              typeof finding.explanation === 'string'
                ? finding.explanation
                : 'No explanation was provided.',
            evidence: Array.isArray(finding.evidence)
              ? finding.evidence.map((entry) => String(entry)).filter(Boolean)
              : [],
            confidence: normalizeConfidence(finding.confidence),
          }
        })
        .filter(Boolean)
    : []

  return {
    summary:
      typeof parsed.summary === 'string'
        ? parsed.summary
        : 'The AI companion could not summarize this scope clearly.',
    findings,
    confidence: normalizeConfidence(parsed.confidence),
    follow_up_questions: Array.isArray(parsed.follow_up_questions)
      ? parsed.follow_up_questions.map((entry) => String(entry)).filter(Boolean).slice(0, 4)
      : [],
    scope,
  }
}

async function callModel(question: string, promptPayload: Record<string, unknown>) {
  const apiKey = Deno.env.get('OPENAI_API_KEY')
  if (!apiKey) {
    throw new Error('Missing OPENAI_API_KEY for journal-ai function.')
  }

  const model = Deno.env.get('OPENAI_MODEL') ?? 'gpt-4.1-mini'

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a journal analysis assistant for a personal trading journal. Answer only from the supplied data. Do not invent statistics. Do not provide financial advice, trade signals, stop placement, entries, exits, or market predictions. Be concise, analytical, and evidence-based. If data is insufficient, say so clearly. Return strict JSON with keys: summary, findings, confidence, follow_up_questions. Each finding must include title, explanation, evidence, confidence.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            question,
            data: promptPayload,
          }),
        },
      ],
    }),
  })

  if (!response.ok) {
    throw new Error(`OpenAI request failed with status ${response.status}.`)
  }

  const data = await response.json()
  const content = data.choices?.[0]?.message?.content

  if (typeof content !== 'string') {
    throw new Error('OpenAI returned an unexpected payload.')
  }

  return JSON.parse(content)
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const authHeader = request.headers.get('Authorization')

    if (!supabaseUrl || !supabaseAnonKey || !authHeader) {
      return new Response('Unauthorized', { status: 401, headers: corsHeaders })
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: {
        headers: {
          Authorization: authHeader,
        },
      },
    })

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return new Response('Unauthorized', { status: 401, headers: corsHeaders })
    }

    const body = (await request.json()) as { question?: string; filters?: TradeFilters }
    const question = body.question?.trim() ?? ''
    const filters = body.filters

    if (!question || !filters) {
      return new Response('Missing question or filters.', { status: 400, headers: corsHeaders })
    }

    const trades = filterTrades(await loadTrades(supabase, user.id, filters), filters)
    const scope = buildScope(filters, trades.length)

    if (disallowedQuestionPattern.test(question)) {
      return Response.json(refusalResponse(scope), { headers: corsHeaders })
    }

    if (trades.length < 3) {
      return Response.json(lowDataResponse(scope), { headers: corsHeaders })
    }

    const summary = buildDashboardSummary(trades)
    const insights = buildInsights(trades)
    const promptPayload = {
      scope,
      metrics: {
        total_net_pnl: summary.totalNetPnl,
        total_gross_pnl: summary.totalGrossPnl,
        total_fees: summary.totalFees,
        total_trades: summary.totalTrades,
        win_rate: summary.winRate,
        loss_rate: summary.lossRate,
        average_winner: summary.averageWinner,
        average_loser: summary.averageLoser,
        largest_winner: summary.largestWinner,
        largest_loser: summary.largestLoser,
        profit_factor: summary.profitFactor,
        expectancy: summary.expectancy,
        average_pnl_per_trade: summary.averagePnlPerTrade,
        max_drawdown: summary.maxDrawdown,
        current_streak: summary.currentStreak,
        best_streak: summary.bestStreak,
        worst_streak: summary.worstStreak,
      },
      recent_periods: summary.recentPeriods,
      breakdowns: {
        setups: compactBreakdown(summary.performanceBySetup),
        symbols: compactBreakdown(summary.performanceBySymbol),
        sides: compactBreakdown(summary.longShortPerformance, 4),
        weekdays: compactBreakdown(summary.performanceByDay, 7),
        time_of_day: compactBreakdown(summary.performanceByTimeOfDay, 5),
        market_conditions: compactBreakdown(summary.performanceByMarketCondition),
        followed_plan: compactBreakdown(summary.performanceByFollowedPlan, 4),
        mistake_tags: compactBreakdown(summary.performanceByMistakeTag),
      },
      rule_based_insights: insights,
      recent_trades: summary.recentTrades.slice(0, 20).map((trade) => ({
        date: trade.trade_date,
        time: trade.trade_time,
        symbol: trade.symbol,
        side: trade.side,
        setup: trade.setup_type,
        timeframe: trade.timeframe,
        market_condition: trade.market_condition,
        followed_plan: trade.followed_plan,
        result: trade.result,
        net_pnl: trade.net_pnl,
        gross_pnl: trade.gross_pnl,
        mistake_tags: trade.mistake_tags,
        tags: trade.tags,
        trade_notes: truncate(trade.trade_notes, 220),
        mistake_notes: truncate(trade.mistake_notes, 180),
      })),
    }

    const modelResult = await callModel(question, promptPayload)
    const normalized = normalizeResponse(modelResult, scope)

    return Response.json(normalized, { headers: corsHeaders })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown journal-ai error.'
    return new Response(message, {
      status: 500,
      headers: corsHeaders,
    })
  }
})
