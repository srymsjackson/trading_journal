import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SeriesDatum } from '../../types/trade'

export function SimpleBarChart({ data, dataKey = 'value' }: { data: SeriesDatum[]; dataKey?: string }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#8ea3b6', fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#8ea3b6', fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            cursor={{ fill: 'transparent' }}
            contentStyle={{
              background: 'var(--tooltip-bg)',
              border: '1px solid var(--tooltip-border)',
              borderRadius: '16px',
              color: 'var(--text)',
            }}
          />
          <Bar
            dataKey={dataKey}
            fill="var(--accent)"
            activeBar={{ fill: 'var(--accent)' }}
            radius={[8, 8, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}