import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { SeriesDatum } from '../../types/trade'

export function SimpleLineChart({ data }: { data: SeriesDatum[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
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
          <Line type="monotone" dataKey="value" stroke="#44d4a0" strokeWidth={3} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}