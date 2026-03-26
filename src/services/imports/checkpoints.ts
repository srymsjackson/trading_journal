import type { ImportCheckpointState, ImportExecution } from '../../types/import'

export const DEFAULT_REPLAY_WINDOW_MINUTES = 60 * 24 * 7

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function toOptionalString(value: unknown) {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function toCursor(value: unknown) {
  return isRecord(value) ? value : null
}

function toTimestamp(value: unknown) {
  const timestamp = toOptionalString(value)

  if (!timestamp) {
    return null
  }

  const parsed = new Date(timestamp)

  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function compareWatermarks(
  left: { executedAt: string | null; executionId: string | null },
  right: { executedAt: string | null; executionId: string | null },
) {
  if (!left.executedAt && !right.executedAt) {
    return 0
  }

  if (!left.executedAt) {
    return -1
  }

  if (!right.executedAt) {
    return 1
  }

  if (left.executedAt > right.executedAt) {
    return 1
  }

  if (left.executedAt < right.executedAt) {
    return -1
  }

  const leftExecutionId = left.executionId ?? ''
  const rightExecutionId = right.executionId ?? ''

  if (leftExecutionId > rightExecutionId) {
    return 1
  }

  if (leftExecutionId < rightExecutionId) {
    return -1
  }

  return 0
}

function subtractMinutes(timestamp: string, minutes: number) {
  return new Date(new Date(timestamp).getTime() - minutes * 60_000).toISOString()
}

export function createEmptyCheckpointState(
  replayWindowMinutes = DEFAULT_REPLAY_WINDOW_MINUTES,
): ImportCheckpointState {
  return {
    version: 1,
    strategy: 'execution_watermark_with_lookback',
    replayWindowMinutes,
    accounts: {},
    updatedAt: null,
  }
}

export function hydrateCheckpointState(value: unknown): ImportCheckpointState | null {
  if (!isRecord(value)) {
    return null
  }

  const replayWindowMinutes =
    typeof value.replayWindowMinutes === 'number' && Number.isFinite(value.replayWindowMinutes)
      ? value.replayWindowMinutes
      : DEFAULT_REPLAY_WINDOW_MINUTES
  const accountsRecord = isRecord(value.accounts) ? value.accounts : {}
  const accounts = Object.fromEntries(
    Object.entries(accountsRecord)
      .filter(([, accountValue]) => isRecord(accountValue))
      .map(([sourceAccountId, accountValue]) => {
        const account = accountValue as Record<string, unknown>

        return [
          sourceAccountId,
          {
            sourceAccountId,
            lastSuccessfulSyncAt: toTimestamp(account.lastSuccessfulSyncAt),
            lastSeenExecutionAt: toTimestamp(account.lastSeenExecutionAt),
            lastSeenExecutionId: toOptionalString(account.lastSeenExecutionId),
            safeReplayFrom: toTimestamp(account.safeReplayFrom),
            cursor: toCursor(account.cursor),
          },
        ]
      }),
  )

  return {
    version: 1,
    strategy: 'execution_watermark_with_lookback',
    replayWindowMinutes,
    accounts,
    updatedAt: toTimestamp(value.updatedAt),
  }
}

export function buildCheckpointAfter(params: {
  previousCheckpoint: ImportCheckpointState | null
  executions: Pick<ImportExecution, 'sourceAccountId' | 'sourceExecutionId' | 'executedAt'>[]
  polledAccountIds?: string[]
  completedAt: string
  replayWindowMinutes?: number
}): ImportCheckpointState {
  const previousCheckpoint = params.previousCheckpoint
    ? hydrateCheckpointState(params.previousCheckpoint)
    : null
  const replayWindowMinutes = params.replayWindowMinutes ?? previousCheckpoint?.replayWindowMinutes ?? DEFAULT_REPLAY_WINDOW_MINUTES
  const nextCheckpoint = createEmptyCheckpointState(replayWindowMinutes)

  for (const [sourceAccountId, accountCheckpoint] of Object.entries(previousCheckpoint?.accounts ?? {})) {
    nextCheckpoint.accounts[sourceAccountId] = {
      ...accountCheckpoint,
    }
  }

  const latestByAccount = new Map<string, { executedAt: string; executionId: string }>()

  for (const execution of params.executions) {
    const current = latestByAccount.get(execution.sourceAccountId)

    if (
      !current ||
      compareWatermarks(
        { executedAt: execution.executedAt, executionId: execution.sourceExecutionId },
        { executedAt: current.executedAt, executionId: current.executionId },
      ) > 0
    ) {
      latestByAccount.set(execution.sourceAccountId, {
        executedAt: execution.executedAt,
        executionId: execution.sourceExecutionId,
      })
    }
  }

  for (const [sourceAccountId, latest] of latestByAccount.entries()) {
    const previousAccount = nextCheckpoint.accounts[sourceAccountId]
    const previousWatermark = {
      executedAt: previousAccount?.lastSeenExecutionAt ?? null,
      executionId: previousAccount?.lastSeenExecutionId ?? null,
    }
    const candidateWatermark = {
      executedAt: latest.executedAt,
      executionId: latest.executionId,
    }
    const watermark = compareWatermarks(candidateWatermark, previousWatermark) >= 0
      ? candidateWatermark
      : previousWatermark

    nextCheckpoint.accounts[sourceAccountId] = {
      sourceAccountId,
      lastSuccessfulSyncAt: params.completedAt,
      lastSeenExecutionAt: watermark.executedAt,
      lastSeenExecutionId: watermark.executionId,
      safeReplayFrom: watermark.executedAt ? subtractMinutes(watermark.executedAt, replayWindowMinutes) : null,
      cursor: previousAccount?.cursor ?? null,
    }
  }

  for (const sourceAccountId of params.polledAccountIds ?? []) {
    if (nextCheckpoint.accounts[sourceAccountId]) {
      nextCheckpoint.accounts[sourceAccountId] = {
        ...nextCheckpoint.accounts[sourceAccountId],
        lastSuccessfulSyncAt: params.completedAt,
      }
      continue
    }

    nextCheckpoint.accounts[sourceAccountId] = {
      sourceAccountId,
      lastSuccessfulSyncAt: params.completedAt,
      lastSeenExecutionAt: null,
      lastSeenExecutionId: null,
      safeReplayFrom: null,
      cursor: null,
    }
  }

  nextCheckpoint.updatedAt = params.completedAt

  return nextCheckpoint
}

export function getCheckpointHighWatermark(checkpoint: ImportCheckpointState | null) {
  if (!checkpoint) {
    return null
  }

  let highWatermark: {
    sourceAccountId: string
    executedAt: string
    executionId: string
  } | null = null

  for (const account of Object.values(checkpoint.accounts)) {
    if (!account.lastSeenExecutionAt || !account.lastSeenExecutionId) {
      continue
    }

    const candidate = {
      sourceAccountId: account.sourceAccountId,
      executedAt: account.lastSeenExecutionAt,
      executionId: account.lastSeenExecutionId,
    }

    if (
      !highWatermark ||
      compareWatermarks(
        { executedAt: candidate.executedAt, executionId: candidate.executionId },
        { executedAt: highWatermark.executedAt, executionId: highWatermark.executionId },
      ) > 0
    ) {
      highWatermark = candidate
    }
  }

  return highWatermark
}