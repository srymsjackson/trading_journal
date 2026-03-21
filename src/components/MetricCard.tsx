interface MetricCardProps {
  label: string
  value: string
  helper?: string
  tone?: 'default' | 'positive' | 'negative'
}

export function MetricCard({ label, value, helper, tone = 'default' }: MetricCardProps) {
  const toneClassName =
    tone === 'positive'
      ? 'text-positive'
      : tone === 'negative'
        ? 'text-negative'
        : 'text-text'

  return (
    <div className="panel p-5">
      <p className="text-xs uppercase tracking-[0.22em] text-text-muted">{label}</p>
      <p className={`mt-3 text-3xl font-semibold ${toneClassName}`}>{value}</p>
      {helper ? <p className="mt-2 text-sm text-text-muted">{helper}</p> : null}
    </div>
  )
}