import type { GroupPerformance } from '../../types/trade'
import { formatCurrency, formatPercent } from '../../lib/utils'

interface BreakdownTableProps {
  title: string
  rows: GroupPerformance[]
  emptyLabel?: string
}

export function BreakdownTable({ title, rows, emptyLabel = 'No data in the current scope.' }: BreakdownTableProps) {
  return (
    <section className="panel p-6">
      <p className="text-xs uppercase tracking-[0.22em] text-accent">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-5 text-sm text-text-muted">{emptyLabel}</p>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="bg-white/5 text-text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Group</th>
                <th className="px-4 py-3 font-medium">Trades</th>
                <th className="px-4 py-3 font-medium">Win rate</th>
                <th className="px-4 py-3 font-medium">Avg PnL</th>
                <th className="px-4 py-3 font-medium">Net PnL</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.name} className="border-t border-border/70">
                  <td className="px-4 py-3 text-text">{row.name}</td>
                  <td className="px-4 py-3 text-text">{row.trades}</td>
                  <td className="px-4 py-3 text-text">{formatPercent(row.winRate)}</td>
                  <td className={`px-4 py-3 ${row.averagePnl >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {formatCurrency(row.averagePnl)}
                  </td>
                  <td className={`px-4 py-3 ${row.netPnl >= 0 ? 'text-positive' : 'text-negative'}`}>
                    {formatCurrency(row.netPnl)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
