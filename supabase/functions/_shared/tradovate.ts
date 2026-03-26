console.log("🔥 TRADOVATE AUTH FILE IS RUNNING 🔥");

export interface TradovateFunctionRequest {
  connectionId: string
  mode: 'manual' | 'scheduled' | 'backfill'
  fromTimestamp?: string | null
  toTimestamp?: string | null
  limit?: number
  accountIds?: string[]
  useMockData?: boolean
}

export interface TradovateConnectionConfig {
  baseUrl?: string
  accessToken?: string
  refreshToken?: string
  accessTokenExpiresAt?: string
  username?: string
  password?: string
  appId?: string
  appVersion?: string
  cid?: string
  sec?: string
  deviceId?: string
  accountIds?: string[]
  mockData?: {
    fills?: TradovateRawFill[]
    orders?: TradovateRawOrder[]
    executions?: TradovateRawExecution[]
  }
  endpoints?: Partial<TradovateEndpointConfig>
}

export interface TradovateEndpointConfig {
  authLoginPath: string
  authRefreshPath: string
  fillsPath: string
  ordersPath: string
  executionsPath: string
}

export interface TradovateRawFill extends Record<string, unknown> {
  id?: string | number
  execId?: string | number
  executionId?: string | number
  orderId?: string | number
  accountId?: string | number
}

export interface TradovateRawOrder extends Record<string, unknown> {
  id?: string | number
  orderId?: string | number
  accountId?: string | number
}

export interface TradovateRawExecution extends Record<string, unknown> {
  id?: string | number
  execId?: string | number
  executionId?: string | number
  orderId?: string | number
  accountId?: string | number
}

export interface TradovateSnapshot {
  checkpoint: Record<string, unknown> | null
  polledAccountIds: string[]
  fills: TradovateRawFill[]
  orders: TradovateRawOrder[]
  executions: TradovateRawExecution[]
  assumptions: string[]
  refreshedConfig: TradovateConnectionConfig | null
}

interface TradovateTokenState {
  accessToken: string
  refreshToken: string | null
  accessTokenExpiresAt: string | null
}

interface TradovateSyncWindow {
  fromTimestamp: string | null
  toTimestamp: string | null
}

const DEFAULT_BASE_URL = Deno.env.get('TRADOVATE_BASE_URL') ?? 'https://demo.tradovateapi.com/v1'
const DEFAULT_HISTORY_LOOKBACK_DAYS = Number(Deno.env.get('TRADOVATE_DEFAULT_BACKFILL_DAYS') ?? '90')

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function redactPreview(value: unknown) {
  if (typeof value === 'string') {
    if (value.length <= 8) {
      return '[redacted]'
    }

    return `${value.slice(0, 4)}...[redacted]...${value.slice(-4)}`
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value
  }

  if (value === null || value === undefined) {
    return value
  }

  if (Array.isArray(value)) {
    return `[array:${value.length}]`
  }

  if (isRecord(value)) {
    return `[object keys:${Object.keys(value).join(',')}]`
  }

  return `[${typeof value}]`
}

function logTradovateAuthResponseShape(label: string, payload: unknown) {
  if (!isRecord(payload)) {
    console.log(`[tradovate-auth] ${label} response was not an object`, {
      type: typeof payload,
    })
    return
  }

  const interestingKeys = [
    'accessToken',
    'access_token',
    'token',
    'authToken',
    'access',
    'mdAccessToken',
    'refreshToken',
    'refresh_token',
    'expirationTime',
    'expiresAt',
    'accessTokenExpiration',
  ] as const

  const preview = Object.fromEntries(
    interestingKeys
      .filter((key) => key in payload)
      .map((key) => [key, redactPreview(payload[key])]),
  )

  console.log(`[tradovate-auth] ${label} response shape`, {
    keys: Object.keys(payload),
    preview,
  })
}

function toTimestamp(value: unknown) {
  const normalized = normalizeString(value)

  if (!normalized) {
    return null
  }

  const parsed = new Date(normalized)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function addDays(timestamp: string, days: number) {
  return new Date(new Date(timestamp).getTime() + days * 24 * 60 * 60_000).toISOString()
}

function subtractDays(timestamp: string, days: number) {
  return addDays(timestamp, -days)
}

function createDefaultEndpoints(): TradovateEndpointConfig {
  return {
    authLoginPath: Deno.env.get('TRADOVATE_AUTH_LOGIN_PATH') ?? '/auth/accesstokenrequest',
    authRefreshPath: Deno.env.get('TRADOVATE_AUTH_REFRESH_PATH') ?? '/auth/renewaccesstoken',
    fillsPath: Deno.env.get('TRADOVATE_FILLS_PATH') ?? '/fill/list',
    ordersPath: Deno.env.get('TRADOVATE_ORDERS_PATH') ?? '/order/list',
    executionsPath: Deno.env.get('TRADOVATE_EXECUTIONS_PATH') ?? '/execution/list',
  }
}

function buildTradovateBaseUrl(config: TradovateConnectionConfig) {
  return normalizeString(config.baseUrl) ?? DEFAULT_BASE_URL
}

function hydrateEndpoints(config: TradovateConnectionConfig) {
  return {
    ...createDefaultEndpoints(),
    ...(config.endpoints ?? {}),
  }
}

function buildTradovateUrl(baseUrl: string, path: string) {
  const normalizedBaseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
  const normalizedPath = path.replace(/^\/+/, '')
  return new URL(normalizedPath, normalizedBaseUrl).toString()
}

function getCheckpointSafeReplayFrom(checkpoint: Record<string, unknown> | null, accountIds: string[]) {
  if (!checkpoint || !isRecord(checkpoint.accounts)) {
    return null
  }

  const accountEntries = Object.entries(checkpoint.accounts).filter(([accountId]) => accountIds.length === 0 || accountIds.includes(accountId))
  let earliest: string | null = null

  for (const [, rawAccount] of accountEntries) {
    if (!isRecord(rawAccount)) {
      continue
    }

    const safeReplayFrom = toTimestamp(rawAccount.safeReplayFrom)
    if (!safeReplayFrom) {
      continue
    }

    if (!earliest || safeReplayFrom < earliest) {
      earliest = safeReplayFrom
    }
  }

  return earliest
}

function deriveSyncWindow(
  request: TradovateFunctionRequest,
  checkpoint: Record<string, unknown> | null,
  accountIds: string[],
): TradovateSyncWindow {
  const now = new Date().toISOString()

  if (request.fromTimestamp || request.toTimestamp) {
    return {
      fromTimestamp: request.fromTimestamp ?? null,
      toTimestamp: request.toTimestamp ?? now,
    }
  }

  if (request.mode === 'scheduled') {
    return {
      fromTimestamp: getCheckpointSafeReplayFrom(checkpoint, accountIds),
      toTimestamp: now,
    }
  }

  if (request.mode === 'backfill') {
    return {
      fromTimestamp: subtractDays(now, DEFAULT_HISTORY_LOOKBACK_DAYS),
      toTimestamp: now,
    }
  }

  return {
    fromTimestamp: getCheckpointSafeReplayFrom(checkpoint, accountIds) ?? subtractDays(now, 7),
    toTimestamp: now,
  }
}

async function requestTradovateJson<T>(params: {
  baseUrl: string
  path: string
  accessToken: string
  body?: Record<string, unknown>
}) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  }

  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`
  }

  const response = await fetch(buildTradovateUrl(params.baseUrl, params.path), {
    method: 'POST',
    headers,
    body: JSON.stringify(params.body ?? {}),
  })

  if (!response.ok) {
    const details = await response.text()
    throw new Error(details || `Tradovate request failed with status ${response.status}.`)
  }

  return (await response.json()) as T
}

function isTokenFresh(config: TradovateConnectionConfig) {
  const accessToken = normalizeString(config.accessToken)
  const expiresAt = toTimestamp(config.accessTokenExpiresAt)

  if (!accessToken) {
    return false
  }

  if (!expiresAt) {
    return true
  }

  return new Date(expiresAt).getTime() > Date.now() + 60_000
}

async function loginWithCredentials(baseUrl: string, endpoints: TradovateEndpointConfig, config: TradovateConnectionConfig) {
  const username = normalizeString(config.username) ?? Deno.env.get('TRADOVATE_USERNAME') ?? null
  const password = normalizeString(config.password) ?? Deno.env.get('TRADOVATE_PASSWORD') ?? null
  const appId = normalizeString(config.appId) ?? Deno.env.get('TRADOVATE_APP_ID') ?? null
  const appVersion = normalizeString(config.appVersion) ?? Deno.env.get('TRADOVATE_APP_VERSION') ?? null
  const cid = normalizeString(config.cid) ?? Deno.env.get('TRADOVATE_CID') ?? null
  const sec = normalizeString(config.sec) ?? Deno.env.get('TRADOVATE_SEC') ?? null
  const deviceId = normalizeString(config.deviceId) ?? Deno.env.get('TRADOVATE_DEVICE_ID') ?? null
  const authUrl = buildTradovateUrl(baseUrl, endpoints.authLoginPath)
  const credentialPresence = {
    username,
    password,
    appId,
    appVersion,
    cid,
    sec,
    deviceId,
  }
  const presentFields = Object.entries(credentialPresence)
    .filter(([, value]) => Boolean(value))
    .map(([field]) => field)
  const missingFields = Object.entries(credentialPresence)
    .filter(([, value]) => !value)
    .map(([field]) => field)

  if (!username || !password) {
    throw new Error('Tradovate credentials are not configured. Provide access/refresh tokens or username/password credentials in the connection config or function environment.')
  }

  const result = await requestTradovateJson<Record<string, unknown>>({
    baseUrl,
    path: endpoints.authLoginPath,
    accessToken: '',
    body: {
      name: username,
      password,
      appId,
      appVersion,
      cid,
      sec,
      deviceId,
    },
  })

  logTradovateAuthResponseShape('login', result)

  const errorText = normalizeString(result.errorText)
  if (errorText) {
    throw new Error(
      `Tradovate auth failed: ${errorText}. url=${authUrl}. presentFields=[${presentFields.join(', ')}]. missingFields=[${missingFields.join(', ')}]`,
    )
  }

  return {
    accessToken: normalizeString(
      result.accessToken ?? result.access_token ?? result.token ?? result.access ?? result.authToken,
    ),
    refreshToken: normalizeString(
      result.mdAccessToken ?? result.refreshToken ?? result.refresh_token ?? result.refresh_token_id,
    ),
    accessTokenExpiresAt: toTimestamp(result.expirationTime ?? result.expiresAt ?? result.accessTokenExpiration),
  } satisfies TradovateTokenState
}

async function refreshAccessToken(baseUrl: string, endpoints: TradovateEndpointConfig, config: TradovateConnectionConfig) {
  const refreshToken = normalizeString(config.refreshToken)

  if (!refreshToken) {
    return null
  }

  const result = await requestTradovateJson<Record<string, unknown>>({
    baseUrl,
    path: endpoints.authRefreshPath,
    accessToken: '',
    body: {
      refreshToken,
    },
  })

  logTradovateAuthResponseShape('refresh', result)

  return {
    accessToken: normalizeString(
      result.accessToken ?? result.access_token ?? result.token ?? result.access ?? result.authToken,
    ),
    refreshToken:
      normalizeString(
        result.mdAccessToken ?? result.refreshToken ?? result.refresh_token ?? result.refresh_token_id,
      ) ?? refreshToken,
    accessTokenExpiresAt: toTimestamp(result.expirationTime ?? result.expiresAt ?? result.accessTokenExpiration),
  } satisfies TradovateTokenState
}

async function ensureAccessToken(config: TradovateConnectionConfig) {
  const baseUrl = buildTradovateBaseUrl(config)
  const endpoints = hydrateEndpoints(config)

  if (isTokenFresh(config) && config.accessToken) {
    return {
      accessToken: config.accessToken,
      refreshedConfig: null,
    }
  }

  const refreshed = await refreshAccessToken(baseUrl, endpoints, config)
  if (refreshed?.accessToken) {
    return {
      accessToken: refreshed.accessToken,
      refreshedConfig: {
        ...config,
        accessToken: refreshed.accessToken,
        refreshToken: refreshed.refreshToken ?? undefined,
        accessTokenExpiresAt: refreshed.accessTokenExpiresAt ?? undefined,
      },
    }
  }

  const authenticated = await loginWithCredentials(baseUrl, endpoints, config)
  if (!authenticated.accessToken) {
    throw new Error('Tradovate authentication succeeded without returning an access token.')
  }

  return {
    accessToken: authenticated.accessToken,
    refreshedConfig: {
      ...config,
      accessToken: authenticated.accessToken,
      refreshToken: authenticated.refreshToken ?? undefined,
      accessTokenExpiresAt: authenticated.accessTokenExpiresAt ?? undefined,
    },
  }
}

function buildListPayload(window: TradovateSyncWindow, accountIds: string[], limit: number | undefined) {
  return {
    startTimestamp: window.fromTimestamp,
    endTimestamp: window.toTimestamp,
    accountIds,
    limit: limit ?? 5000,
  }
}

function coerceArray<T>(value: unknown) {
  if (Array.isArray(value)) {
    return value as T[]
  }

  if (isRecord(value)) {
    if (Array.isArray(value.items)) {
      return value.items as T[]
    }

    if (Array.isArray(value.data)) {
      return value.data as T[]
    }

    if (Array.isArray(value.result)) {
      return value.result as T[]
    }
  }

  return []
}

export async function fetchTradovateSnapshot(
  request: TradovateFunctionRequest,
  config: TradovateConnectionConfig,
  checkpoint: Record<string, unknown> | null,
) : Promise<TradovateSnapshot> {
  const requestedAccountIds = request.accountIds?.filter(Boolean) ?? []
  const configuredAccountIds = (config.accountIds ?? []).map((value) => String(value)).filter(Boolean)
  const polledAccountIds = requestedAccountIds.length > 0 ? requestedAccountIds : configuredAccountIds
  const syncWindow = deriveSyncWindow(request, checkpoint, polledAccountIds)
  const assumptions: string[] = []

  if (request.useMockData || Deno.env.get('TRADOVATE_MOCK_MODE') === 'true') {
    assumptions.push('Tradovate sync is running in mock mode. Returned payloads come from import_connections.config.mockData or empty arrays.')
    return {
      checkpoint,
      polledAccountIds,
      fills: config.mockData?.fills ?? [],
      orders: config.mockData?.orders ?? [],
      executions: config.mockData?.executions ?? [],
      assumptions,
      refreshedConfig: null,
    }
  }

  assumptions.push('Tradovate endpoint paths can vary by environment or entitlement. This integration keeps endpoint paths configurable through connection config or function environment variables.')

  const { accessToken, refreshedConfig } = await ensureAccessToken(config)
  const baseUrl = buildTradovateBaseUrl(config)
  const endpoints = hydrateEndpoints(config)
  const payload = buildListPayload(syncWindow, polledAccountIds, request.limit)
  const [fillsResult, ordersResult, executionsResult] = await Promise.all([
    requestTradovateJson<unknown>({ baseUrl, path: endpoints.fillsPath, accessToken, body: payload }),
    requestTradovateJson<unknown>({ baseUrl, path: endpoints.ordersPath, accessToken, body: payload }),
    requestTradovateJson<unknown>({ baseUrl, path: endpoints.executionsPath, accessToken, body: payload }),
  ])

  return {
    checkpoint,
    polledAccountIds,
    fills: coerceArray<TradovateRawFill>(fillsResult),
    orders: coerceArray<TradovateRawOrder>(ordersResult),
    executions: coerceArray<TradovateRawExecution>(executionsResult),
    assumptions,
    refreshedConfig,
  }
}