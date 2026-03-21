import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SeriesDatum } from '../../types/trade'

export function SimpleBarChart({ data, dataKey = 'value' }: { data: SeriesDatum[]; dataKey?: string }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid stroke="rgba(136, 173, 205, 0.10)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#8ea3b6', fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#8ea3b6', fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              background: 'rgba(8, 19, 29, 0.96)',
              border: '1px solid rgba(136, 173, 205, 0.22)',
              borderRadius: '16px',
              color: '#ebf2f8',
            }}
          />
          <Bar dataKey={dataKey} fill="#44d4a0" radius={[8, 8, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}