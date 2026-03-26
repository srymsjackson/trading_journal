import type { ImportExecution, ReconstructionResult } from '../../../types/import'
import { groupExecutionsByLifecycle } from './executionGrouping'
import { analyzeExecutionGroup } from './positionLifecycle'

export function reconstructTrades(executions: ImportExecution[]): ReconstructionResult[] {
  const { groups, groupIssues } = groupExecutionsByLifecycle(executions)

  return groups.map((group) => {
    const issues = groupIssues.get(group.groupKey)

    if (issues && issues.length > 0) {
      return {
        status: 'needs_review' as const,
        userId: group.userId,
        source: group.source,
        draft: null,
        issues,
        links: group.executions.map((execution, index) => ({
          importExecutionId: execution.id,
          sequence: index,
        })),
      }
    }

    return analyzeExecutionGroup(group)
  })
}