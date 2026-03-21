interface StatusBadgeProps {
  label: string
  tone?: 'neutral' | 'positive' | 'negative' | 'warning'
}

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const toneClassName = {
    neutral: 'border-border text-text-muted',
    positive: 'border-positive/30 bg-positive/10 text-positive',
    negative: 'border-negative/30 bg-negative/10 text-negative',
    warning: 'border-warning/30 bg-warning/10 text-warning',
  }[tone]

  return <span className={`pill ${toneClassName}`}>{label}</span>
}