import type { ImportExecution, ImportSource, ValidationIssue } from '../../../types/import'

export interface ExecutionGroup {
  groupKey: string
  userId: string
  source: ImportSource
  sourceAccountId: string
  symbol: string
  hasPositionScope: boolean
  executions: ImportExecution[]
}

export interface GroupedExecutionsResult {
  groups: ExecutionGroup[]
  groupIssues: Map<string, ValidationIssue[]>
}

function buildIssue(field: string, code: string, message: string): ValidationIssue {
  return {
    field,
    code,
    message,
    severity: 'warning',
  }
}

function compareExecutions(left: ImportExecution, right: ImportExecution) {
  const timeDifference = new Date(left.executedAt).getTime() - new Date(right.executedAt).getTime()

  if (timeDifference !== 0) {
    return timeDifference
  }

  return left.sourceExecutionId.localeCompare(right.sourceExecutionId)
}

function buildScopedGroupKey(execution: ImportExecution) {
  return [execution.source, execution.sourceAccountId, execution.symbol, execution.sourcePositionId].join('|')
}

function buildFallbackGroupKey(execution: ImportExecution) {
  return [execution.source, execution.sourceAccountId, execution.symbol, 'unscoped'].join('|')
}

// Prefer explicit position identifiers. If the source does not provide them, fall back to
// account + symbol and let lifecycle analysis decide whether the sequence is trustworthy enough.
export function groupExecutionsByLifecycle(executions: ImportExecution[]) {
  const groups = new Map<string, ExecutionGroup>()
  const groupIssues = new Map<string, ValidationIssue[]>()

  for (const execution of executions) {
    const groupKey = execution.sourcePositionId
      ? buildScopedGroupKey(execution)
      : buildFallbackGroupKey(execution)
    const existing = groups.get(groupKey)

    if (!existing) {
      groups.set(groupKey, {
        groupKey,
        userId: execution.userId,
        source: execution.source,
        sourceAccountId: execution.sourceAccountId,
        symbol: execution.symbol,
        hasPositionScope: execution.sourcePositionId !== null,
        executions: [execution],
      })
      continue
    }

    existing.executions.push(execution)
  }

  const grouped = Array.from(groups.values()).map((group) => ({
    ...group,
    executions: [...group.executions].sort(compareExecutions),
  }))

  const unscopedCounts = new Map<string, number>()
  const unscopedGroupsByKey = new Map<string, string[]>()

  for (const group of grouped) {
    if (!group.hasPositionScope) {
      const key = [group.source, group.sourceAccountId, group.symbol].join('|')
      unscopedCounts.set(key, (unscopedCounts.get(key) ?? 0) + 1)
      const currentGroupKeys = unscopedGroupsByKey.get(key) ?? []
      currentGroupKeys.push(group.groupKey)
      unscopedGroupsByKey.set(key, currentGroupKeys)
    }
  }

  for (const [key, count] of unscopedCounts) {
    if (count > 1) {
      const issue = buildIssue(
        'sourcePositionId',
        'overlapping_unscoped_groups',
        `Multiple unscoped execution groups were found for ${key}.`,
      )

      for (const groupKey of unscopedGroupsByKey.get(key) ?? []) {
        const issuesForGroup = groupIssues.get(groupKey) ?? []
        issuesForGroup.push(issue)
        groupIssues.set(groupKey, issuesForGroup)
      }
    }
  }

  return {
    groups: grouped,
    groupIssues,
  }
}